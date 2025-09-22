package backend.SSAFY_PTJ2.adapter.api.socketio;

import backend.SSAFY_PTJ2.application.ProcessingOrchestrator;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingResult;
import backend.SSAFY_PTJ2.domain.common.dto.TextProcessingRequest;
import com.corundumstudio.socketio.SocketIOServer;
import com.corundumstudio.socketio.listener.DataListener;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import jakarta.annotation.PostConstruct;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

/**
 * 텍스트 필터링 관련 Socket.IO 이벤트 핸들러 - 개발자 D 담당
 *
 * 변경사항:
 * - 기존 비동기 처리 → 동기 처리로 변경
 * - ProcessingOrchestrator를 통한 통합 처리 플로우 사용
 * - Notion 명세 기준 이벤트명 사용 (text-analysis)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class TextFilterHandler {

    private final SocketIOServer socketIOServer;
    private final ProcessingOrchestrator processingOrchestrator;

    @PostConstruct
    public void registerEventListeners() {
        registerTextAnalysisListener();
    }

    /**
     * text-analysis 이벤트 리스너 등록
     * 텍스트 컨텐츠 AI 분석 요청을 동기적으로 처리합니다.
     */
    private void registerTextAnalysisListener() {
        DataListener<Object> onTextAnalysis = (client, data, ackSender) -> {
            String requestId = UUID.randomUUID().toString();
            log.info("텍스트 분석 요청 수신 - 요청 ID: {}, 세션: {}", requestId, client.getSessionId());

            try {
                // 1. 요청 데이터를 TextProcessingRequest로 변환
                TextProcessingRequest request = convertToTextProcessingRequest(data, client.getSessionId().toString(), requestId);

                // 2. 동기적으로 전체 처리 플로우 실행
                ProcessingResult result = processingOrchestrator.processSync(request);

                // 3. ACK 응답으로 결과 전송 (별도 이벤트 대신)
                if (result.isSuccess()) {
                    ackSender.sendAckData(convertToClientResponse(result));
                    log.info("텍스트 분석 완료 - 요청 ID: {}, 소요시간: {}ms",
                        requestId, result.getProcessingTimeMs());
                } else {
                    ackSender.sendAckData(createErrorResponse(result.getErrorInfo()));
                    log.warn("텍스트 분석 실패 - 요청 ID: {}, 오류: {}",
                        requestId, result.getErrorInfo().getErrorMessage());
                }

            } catch (Exception e) {
                log.error("텍스트 분석 핸들러 오류 - 요청 ID: {}", requestId, e);
                ackSender.sendAckData(createErrorResponse("SV102", "서버 내부 오류", "시스템"));
            }
        };

        socketIOServer.addEventListener("text-analysis", Object.class, onTextAnalysis);
    }

    /**
     * 입력 데이터를 TextProcessingRequest로 변환
     * TODO: 개발자 D가 실제 JSON 파싱 로직 구현
     */
    private TextProcessingRequest convertToTextProcessingRequest(Object data, String sessionId, String requestId) {
        // TODO: 실제 데이터 파싱 및 변환 로직 구현
        // - JSON 데이터에서 textElements 배열 추출
        // - 우선순위 판별 (뷰포트 여부 확인)
        // - 유효성 검증 수행

        // 임시 구현 - 실제로는 JSON 파싱 필요
        Map<String, Object> textData = (Map<String, Object>) data;
        String elementId = (String) textData.get("elementId");
        String textContent = (String) textData.get("content");
        String pageUrl = (String) textData.get("pageUrl");

        return TextProcessingRequest.builder()
            .requestId(requestId)
            .priority(ProcessingRequest.Priority.NORMAL) // TODO: 실제 우선순위 판별 로직
            .timestamp(LocalDateTime.now())
            .sessionId(sessionId)
            .elementId(elementId)
            .pageUrl(pageUrl)
            .textContent(textContent)
            .originalData(textData)
            .build();
    }

    /**
     * ProcessingResult를 클라이언트 응답 형식으로 변환
     * TODO: 개발자 D가 클라이언트 응답 스펙에 맞게 구현
     */
    private Object convertToClientResponse(ProcessingResult result) {
        // TODO: Notion 명세에 맞는 응답 형식으로 변환
        // - 혐오 텍스트 감지 여부
        // - 카테고리별 분류 결과
        // - 혐오 텍스트 범위 정보 등

        return Map.of(
            "requestId", result.getRequestId(),
            "success", result.isSuccess(),
            "analysisResult", result.getAnalysisResult(),
            "processingTime", result.getProcessingTimeMs(),
            "fromCache", result.isFromCache()
        );
    }

    /**
     * 에러 응답 생성 (ProcessingResult.ErrorInfo 기반)
     */
    private Object createErrorResponse(ProcessingResult.ErrorInfo errorInfo) {
        return Map.of(
            "success", false,
            "errorCode", errorInfo.getErrorCode(),
            "message", errorInfo.getErrorMessage(),
            "category", errorInfo.getCategory(),
            "timestamp", System.currentTimeMillis()
        );
    }

    /**
     * 에러 응답 생성 (직접 생성)
     */
    private Object createErrorResponse(String errorCode, String message, String category) {
        return Map.of(
            "success", false,
            "errorCode", errorCode,
            "message", message,
            "category", category,
            "timestamp", System.currentTimeMillis()
        );
    }
}