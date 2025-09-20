package backend.SSAFY_PTJ2.adapter.api.socketio;

import backend.SSAFY_PTJ2.application.MessageApplicationService;
import backend.SSAFY_PTJ2.domain.common.dto.GeneralMessageDto;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAnalysisRequestDto;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAnalysisResponseDto;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterRequestDto;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterResponseDto;
import backend.SSAFY_PTJ2.infrastructure.redis.RedisQueueService;
import backend.SSAFY_PTJ2.application.imagefilter.ImageCacheUseCase;
import com.corundumstudio.socketio.SocketIOServer;
import com.corundumstudio.socketio.listener.ConnectListener;
import com.corundumstudio.socketio.listener.DataListener;
import com.corundumstudio.socketio.listener.DisconnectListener;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import javax.annotation.PostConstruct;

@Slf4j
@Component
@RequiredArgsConstructor
public class MessageSocketHandler {

    private final SocketIOServer socketIOServer;
    private final MessageApplicationService messageApplicationService;
    private final RedisQueueService redisQueueService;
    private final ImageCacheUseCase imageCacheUseCase;

    @PostConstruct
    public void startServer() {
        // 연결 리스너
        ConnectListener onConnected = client -> {
            log.info("클라이언트 연결: {}", client.getSessionId());
            client.sendEvent("connection_confirmed", "연결이 성공했습니다.");
        };

        // 연결 해제 리스너
        DisconnectListener onDisconnected = client -> {
            log.info("클라이언트 연결 해제: {}", client.getSessionId());
        };

        // 일반 메시지 수신 리스너
        DataListener<GeneralMessageDto> onMessageReceived = (client, data, ackSender) -> {
            log.info("메시지 수신: {} from {}", data, client.getSessionId());
            try {
                GeneralMessageDto response = messageApplicationService.processMessage(data);
                client.sendEvent("message_processed", response);
            } catch (Exception e) {
                log.error("메시지 처리 중 오류 발생", e);
                client.sendEvent("error", "메시지 처리 중 오류가 발생했습니다: " + e.getMessage());
            }
        };

        // ========================================
        // 텍스트 분석 요청 리스너 (비동기 큐 처리)
        // ========================================
        DataListener<TextAnalysisRequestDto> onTextFilterRequest = (client, data, ackSender) -> {
            log.info("텍스트 분석 요청 수신: content={}, client={}",
                data.getContent() != null ? data.getContent().substring(0, Math.min(50, data.getContent().length())) + "..." : "null",
                client.getSessionId());

            try {
                // 1. 고유한 작업 ID 생성 (UUID 기반)
                String jobId = java.util.UUID.randomUUID().toString();
                log.debug("작업 ID 생성: {}", jobId);

                // 2. 송신자 정보 설정 (클라이언트 세션 ID)
                data.setSenderId(client.getSessionId().toString());
                data.setTimestamp(java.time.LocalDateTime.now());
                data.setStatus(backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto.ProcessStatus.PENDING);

                // 3. Redis에 작업-클라이언트 매핑 저장
                // Key: job_client_mapping, Field: jobId, Value: clientSessionId
                redisQueueService.mapJobToClient(jobId, client.getSessionId().toString());
                log.debug("작업-클라이언트 매핑 저장: {} -> {}", jobId, client.getSessionId());

                // 4. Redis 텍스트 큐에 작업 추가
                // 큐가 배치 사이즈에 도달하면 자동으로 FastAPI 호출 트리거
                redisQueueService.addToTextQueue(jobId, data);
                log.info("텍스트 분석 작업 큐에 추가 완료: jobId={}", jobId);

                // 5. 클라이언트에게 작업 접수 확인 응답
                client.sendEvent("text_analysis_accepted", java.util.Map.of(
                    "jobId", jobId,
                    "message", "텍스트 분석 요청이 접수되었습니다",
                    "timestamp", java.time.LocalDateTime.now()
                ));

            } catch (Exception e) {
                log.error("텍스트 분석 요청 처리 중 오류 발생: client={}", client.getSessionId(), e);

                // 에러 발생 시 클라이언트에게 즉시 에러 응답
                client.sendEvent("text_analysis_error", java.util.Map.of(
                    "error", true,
                    "message", "텍스트 분석 요청 처리 중 오류가 발생했습니다: " + e.getMessage(),
                    "timestamp", java.time.LocalDateTime.now()
                ));
            }
        };

        // ========================================
        // 이미지 필터링 요청 리스너 (비동기 큐 처리)
        // ========================================
        DataListener<ImageFilterRequestDto> onImageFilterRequest = (client, data, ackSender) -> {
            log.info("이미지 필터링 요청 수신: elementId={}, size={}KB, mimeType={}, client={}",
                data.getElementId() != null ? data.getElementId() : "unknown",
                data.getImageData() != null ? data.getImageData().length / 1024 : 0,
                data.getMimeType() != null ? data.getMimeType() : "unknown",
                client.getSessionId());

            try {
                // 1. 고유한 작업 ID 생성
                String jobId = java.util.UUID.randomUUID().toString();
                log.debug("이미지 작업 ID 생성: {}", jobId);

                // 2. 송신자 정보 설정
                data.setSenderId(client.getSessionId().toString());
                data.setTimestamp(java.time.LocalDateTime.now());
                data.setStatus(backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto.ProcessStatus.PENDING);

                // 3. 이미지 데이터 검증 (Blob 바이너리 데이터 검증)
                if (data.getImageData() == null || data.getImageData().length == 0) {
                    throw new IllegalArgumentException("이미지 데이터가 비어있습니다");
                }

                // 바이너리 데이터 크기 제한 체크 (예: 10MB)
                if (data.getImageData().length > 10 * 1024 * 1024) {
                    throw new IllegalArgumentException("이미지 크기가 너무 큽니다 (최대 10MB)");
                }

                // MIME 타입 검증
                if (data.getMimeType() == null || !data.getMimeType().startsWith("image/")) {
                    throw new IllegalArgumentException("지원하지 않는 이미지 형식입니다");
                }

                // Element ID 검증
                if (data.getElementId() == null || data.getElementId().trim().isEmpty()) {
                    throw new IllegalArgumentException("이미지 요소 ID가 필요합니다");
                }

                // 4. Redis에 작업-클라이언트 매핑 저장
                redisQueueService.mapJobToClient(jobId, client.getSessionId().toString());
                log.debug("이미지 작업-클라이언트 매핑 저장: {} -> {}", jobId, client.getSessionId());

                // 5. 이미지 캐시 UseCase를 통해 처리 (중복 검사 후 큐 추가 또는 캐시 결과 반환)
                imageCacheUseCase.processImageRequest(jobId, data, client.getSessionId().toString());
                log.info("이미지 필터링 요청 처리 완료: jobId={}", jobId);

                // 6. 클라이언트에게 작업 접수 확인 응답
                client.sendEvent("image_analysis_accepted", java.util.Map.of(
                    "jobId", jobId,
                    "message", "이미지 필터링 요청이 접수되었습니다",
                    "elementId", data.getElementId() != null ? data.getElementId() : "unknown",
                    "mimeType", data.getMimeType() != null ? data.getMimeType() : "unknown",
                    "size", data.getSize(),
                    "timestamp", java.time.LocalDateTime.now()
                ));

            } catch (IllegalArgumentException e) {
                log.warn("이미지 요청 검증 실패: client={}, error={}", client.getSessionId(), e.getMessage());

                // 검증 실패 시 클라이언트에게 에러 응답
                client.sendEvent("image_analysis_error", java.util.Map.of(
                    "error", true,
                    "message", e.getMessage(),
                    "type", "VALIDATION_ERROR",
                    "timestamp", java.time.LocalDateTime.now()
                ));

            } catch (Exception e) {
                log.error("이미지 필터링 요청 처리 중 오류 발생: client={}", client.getSessionId(), e);

                // 서버 에러 발생 시 클라이언트에게 에러 응답
                client.sendEvent("image_analysis_error", java.util.Map.of(
                    "error", true,
                    "message", "이미지 필터링 요청 처리 중 오류가 발생했습니다: " + e.getMessage(),
                    "type", "SERVER_ERROR",
                    "timestamp", java.time.LocalDateTime.now()
                ));
            }
        };

        // 리스너 등록
        socketIOServer.addConnectListener(onConnected);
        socketIOServer.addDisconnectListener(onDisconnected);
        socketIOServer.addEventListener("extension_message", GeneralMessageDto.class, onMessageReceived);
        socketIOServer.addEventListener("text-analysis", TextAnalysisRequestDto.class, onTextFilterRequest);
        socketIOServer.addEventListener("image_filter_request", ImageFilterRequestDto.class, onImageFilterRequest);

        socketIOServer.start();

        log.info("Socket.IO 서버가 시작되었습니다. Port: {}", socketIOServer.getConfiguration().getPort());
    }
}
