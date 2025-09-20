package backend.SSAFY_PTJ2.infrastructure.socket;

import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAnalysisResponseDto;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterResponseDto;
import com.corundumstudio.socketio.SocketIOClient;
import com.corundumstudio.socketio.SocketIOServer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Socket.IO 결과 전송 서비스
 *
 * 책임:
 * 1. 분석 완료된 결과를 해당 클라이언트에게 Socket.IO 이벤트로 전송
 * 2. 클라이언트 연결 상태 추적 및 관리
 * 3. 전송 실패 시 재시도 및 에러 처리
 * 4. 대량 결과 전송 시 부하 분산
 *
 * Socket.IO 이벤트:
 * - text_filter_response: 텍스트 분석 결과
 * - image_filter_response: 이미지 분석 결과
 * - analysis_error: 분석 처리 오류
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SocketResultSender {

    @Autowired
    private final SocketIOServer socketIOServer;

    // 클라이언트 연결 상태 캐시 (성능 최적화용)
    private final Map<String, ClientConnectionInfo> clientConnectionCache = new ConcurrentHashMap<>();

    // 비동기 전송을 위한 스케줄러
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(5);

    // ========================================
    // 텍스트 분석 결과 전송
    // ========================================

    /**
     * 텍스트 분석 결과를 클라이언트에게 전송
     *
     * @param clientSessionId 클라이언트 세션 ID
     * @param result 텍스트 분석 완료 결과
     */
    public void sendTextResult(String clientSessionId, TextAnalysisResponseDto result) {
        log.debug("텍스트 결과 전송 시작: client={}, hasIssues={}",
            clientSessionId, result.getDetectedIssues() != null && !result.getDetectedIssues().isEmpty());

        try {
            // 1. 클라이언트 연결 상태 확인
            SocketIOClient client = getConnectedClient(clientSessionId);
            if (client == null) {
                log.warn("텍스트 결과 전송 실패 - 클라이언트 연결 끊어짐: client={}", clientSessionId);
                return;
            }

            // 2. 결과 데이터 검증 및 정제
            Map<String, Object> responseData = prepareTextResponseData(result);

            // 3. Socket.IO 이벤트 전송
            client.sendEvent("text_filter_response", responseData);

            // 4. 전송 성공 로깅
            logTextResultSent(clientSessionId, result);

            // 5. 클라이언트 연결 정보 업데이트
            updateClientConnectionInfo(clientSessionId, true);

        } catch (Exception e) {
            log.error("텍스트 결과 전송 중 오류 발생: client={}", clientSessionId, e);

            // 에러 발생 시 에러 이벤트 전송 시도
            sendErrorEvent(clientSessionId, "텍스트 결과 전송 오류", "TEXT_RESULT_ERROR");
        }
    }

    /**
     * 텍스트 응답 데이터 준비 및 정제
     */
    private Map<String, Object> prepareTextResponseData(TextAnalysisResponseDto result) {
        return Map.of(
            "originalText", result.getOriginalText() != null ? result.getOriginalText() : "",
            "filteredText", result.getFilteredText() != null ? result.getFilteredText() : "",
            "detectedIssues", result.getDetectedIssues() != null ? result.getDetectedIssues() : java.util.List.of(),
            "confidenceScore", result.getConfidenceScore() != null ? result.getConfidenceScore() : 0.0,
            "status", result.getStatus() != null ? result.getStatus().toString() : "UNKNOWN",
            "errorMessage", result.getErrorMessage(),
            "timestamp", result.getTimestamp() != null ? result.getTimestamp().toString() : LocalDateTime.now().toString(),
            "analysisResults", result.getAnalysisResults() != null ? result.getAnalysisResults() : Map.of()
        );
    }

    /**
     * 텍스트 결과 전송 로깅
     */
    private void logTextResultSent(String clientSessionId, TextAnalysisResponseDto result) {
        int issueCount = result.getDetectedIssues() != null ? result.getDetectedIssues().size() : 0;
        boolean isFiltered = !result.getOriginalText().equals(result.getFilteredText());

        log.info("텍스트 결과 전송 완료: client={}, issueCount={}, filtered={}, confidence={}",
            clientSessionId, issueCount, isFiltered, result.getConfidenceScore());
    }

    // ========================================
    // 이미지 분석 결과 전송
    // ========================================

    /**
     * 이미지 분석 결과를 클라이언트에게 전송
     *
     * @param clientSessionId 클라이언트 세션 ID
     * @param result 이미지 분석 완료 결과
     */
    public void sendImageResult(String clientSessionId, ImageFilterResponseDto result) {
        log.debug("이미지 결과 전송 시작: client={}, result={}, violationCount={}",
            clientSessionId, result.getResult(),
            result.getViolations() != null ? result.getViolations().size() : 0);

        try {
            // 1. 클라이언트 연결 상태 확인
            SocketIOClient client = getConnectedClient(clientSessionId);
            if (client == null) {
                log.warn("이미지 결과 전송 실패 - 클라이언트 연결 끊어짐: client={}", clientSessionId);
                return;
            }

            // 2. 결과 데이터 검증 및 정제 (이미지 데이터 크기 고려)
            Map<String, Object> responseData = prepareImageResponseData(result);

            // 3. Socket.IO 이벤트 전송 (이미지는 비동기로 전송할 수 있음)
            if (isLargeImageResult(result)) {
                sendImageResultAsync(client, responseData, clientSessionId);
            } else {
                client.sendEvent("image_filter_response", responseData);
            }

            // 4. 전송 성공 로깅
            logImageResultSent(clientSessionId, result);

            // 5. 클라이언트 연결 정보 업데이트
            updateClientConnectionInfo(clientSessionId, true);

        } catch (Exception e) {
            log.error("이미지 결과 전송 중 오류 발생: client={}", clientSessionId, e);

            // 에러 발생 시 에러 이벤트 전송 시도
            sendErrorEvent(clientSessionId, "이미지 결과 전송 오류", "IMAGE_RESULT_ERROR");
        }
    }

    /**
     * 이미지 응답 데이터 준비 및 정제
     */
    private Map<String, Object> prepareImageResponseData(ImageFilterResponseDto result) {
        return Map.of(
            "originalFileName", result.getOriginalFileName() != null ? result.getOriginalFileName() : "unknown",
            "result", result.getResult() != null ? result.getResult().toString() : "UNKNOWN",
            "filteredImageData", result.getFilteredImageData(), // null일 수 있음 (차단된 경우)
            "violations", result.getViolations() != null ? result.getViolations() : java.util.List.of(),
            "confidenceScore", result.getConfidenceScore() != null ? result.getConfidenceScore() : 0.0,
            "status", result.getStatus() != null ? result.getStatus().toString() : "UNKNOWN",
            "errorMessage", result.getErrorMessage(),
            "timestamp", result.getTimestamp() != null ? result.getTimestamp().toString() : LocalDateTime.now().toString(),
            "analysisDetails", result.getAnalysisDetails() != null ? result.getAnalysisDetails() : Map.of()
        );
    }

    /**
     * 큰 이미지 결과인지 확인 (비동기 전송 필요 여부)
     */
    private boolean isLargeImageResult(ImageFilterResponseDto result) {
        return result.getFilteredImageData() != null &&
               result.getFilteredImageData().length() > 1024 * 1024; // 1MB 이상
    }

    /**
     * 이미지 결과 비동기 전송
     */
    private void sendImageResultAsync(SocketIOClient client, Map<String, Object> responseData, String clientSessionId) {
        scheduler.execute(() -> {
            try {
                // 비동기로 이미지 결과 전송
                client.sendEvent("image_filter_response", responseData);
                log.debug("이미지 결과 비동기 전송 완료: client={}", clientSessionId);

            } catch (Exception e) {
                log.error("이미지 결과 비동기 전송 실패: client={}", clientSessionId, e);
            }
        });
    }

    /**
     * 이미지 결과 전송 로깅
     */
    private void logImageResultSent(String clientSessionId, ImageFilterResponseDto result) {
        int violationCount = result.getViolations() != null ? result.getViolations().size() : 0;
        boolean isBlocked = result.getResult() == ImageFilterResponseDto.FilterResult.BLOCKED;

        log.info("이미지 결과 전송 완료: client={}, result={}, violationCount={}, confidence={}",
            clientSessionId, result.getResult(), violationCount, result.getConfidenceScore());
    }

    // ========================================
    // 에러 이벤트 전송
    // ========================================

    /**
     * 분석 처리 에러를 클라이언트에게 전송
     *
     * @param clientSessionId 클라이언트 세션 ID
     * @param errorMessage 에러 메시지
     * @param errorType 에러 타입
     */
    public void sendErrorEvent(String clientSessionId, String errorMessage, String errorType) {
        log.debug("에러 이벤트 전송: client={}, type={}, message={}", clientSessionId, errorType, errorMessage);

        try {
            SocketIOClient client = getConnectedClient(clientSessionId);
            if (client == null) {
                log.warn("에러 이벤트 전송 실패 - 클라이언트 연결 끊어짐: client={}", clientSessionId);
                return;
            }

            Map<String, Object> errorData = Map.of(
                "error", true,
                "type", errorType,
                "message", errorMessage,
                "timestamp", LocalDateTime.now().toString()
            );

            client.sendEvent("analysis_error", errorData);

            log.info("에러 이벤트 전송 완료: client={}, type={}", clientSessionId, errorType);

        } catch (Exception e) {
            log.error("에러 이벤트 전송 실패: client={}, type={}", clientSessionId, errorType, e);
        }
    }

    // ========================================
    // 클라이언트 연결 관리
    // ========================================

    /**
     * 연결된 클라이언트 조회
     */
    private SocketIOClient getConnectedClient(String clientSessionId) {
        try {
            UUID sessionUUID = UUID.fromString(clientSessionId);
            SocketIOClient client = socketIOServer.getClient(sessionUUID);

            if (client != null && client.isChannelOpen()) {
                return client;
            } else {
                // 연결이 끊어진 클라이언트 정보 정리
                removeClientFromCache(clientSessionId);
                return null;
            }

        } catch (IllegalArgumentException e) {
            log.warn("잘못된 클라이언트 세션 ID: {}", clientSessionId);
            return null;
        } catch (Exception e) {
            log.error("클라이언트 조회 중 오류: client={}", clientSessionId, e);
            return null;
        }
    }

    /**
     * 클라이언트 연결 정보 업데이트
     */
    private void updateClientConnectionInfo(String clientSessionId, boolean lastSendSuccess) {
        ClientConnectionInfo info = clientConnectionCache.computeIfAbsent(
            clientSessionId,
            k -> new ClientConnectionInfo()
        );

        info.setLastSendTime(LocalDateTime.now());
        info.setLastSendSuccess(lastSendSuccess);
        info.incrementSendCount();
    }

    /**
     * 캐시에서 클라이언트 정보 제거
     */
    private void removeClientFromCache(String clientSessionId) {
        clientConnectionCache.remove(clientSessionId);
        log.debug("클라이언트 연결 정보 캐시에서 제거: client={}", clientSessionId);
    }

    // ========================================
    // 모니터링 및 관리
    // ========================================

    /**
     * 연결된 클라이언트 수 조회
     */
    public int getConnectedClientCount() {
        return socketIOServer.getAllClients().size();
    }

    /**
     * 특정 클라이언트의 연결 상태 확인
     */
    public boolean isClientConnected(String clientSessionId) {
        return getConnectedClient(clientSessionId) != null;
    }

    /**
     * 캐시된 클라이언트 정보 조회
     */
    public ClientConnectionInfo getClientConnectionInfo(String clientSessionId) {
        return clientConnectionCache.get(clientSessionId);
    }

    /**
     * 정리 작업 (주기적으로 호출되어야 함)
     * 연결이 끊어진 클라이언트 정보를 캐시에서 제거
     */
    public void cleanupDisconnectedClients() {
        long cleaned = clientConnectionCache.entrySet().removeIf(entry -> {
            String clientId = entry.getKey();
            return !isClientConnected(clientId);
        });

        if (cleaned > 0) {
            log.info("연결 끊어진 클라이언트 정보 정리 완료: {} 개", cleaned);
        }
    }

    // ========================================
    // 내부 클래스: 클라이언트 연결 정보
    // ========================================

    /**
     * 클라이언트 연결 상태 정보
     */
    public static class ClientConnectionInfo {
        private LocalDateTime lastSendTime;
        private boolean lastSendSuccess;
        private int totalSendCount;

        public ClientConnectionInfo() {
            this.lastSendTime = LocalDateTime.now();
            this.lastSendSuccess = true;
            this.totalSendCount = 0;
        }

        // Getters and Setters
        public LocalDateTime getLastSendTime() { return lastSendTime; }
        public void setLastSendTime(LocalDateTime lastSendTime) { this.lastSendTime = lastSendTime; }

        public boolean isLastSendSuccess() { return lastSendSuccess; }
        public void setLastSendSuccess(boolean lastSendSuccess) { this.lastSendSuccess = lastSendSuccess; }

        public int getTotalSendCount() { return totalSendCount; }
        public void incrementSendCount() { this.totalSendCount++; }
    }
}