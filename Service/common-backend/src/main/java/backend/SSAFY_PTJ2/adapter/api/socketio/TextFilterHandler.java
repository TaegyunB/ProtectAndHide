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
import java.util.ArrayList;
import java.util.List;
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
                // 1. 배열 데이터를 하나의 배치 TextProcessingRequest로 변환
                List<Map<String, Object>> textArray = (List<Map<String, Object>>) data;

                TextProcessingRequest batchRequest = convertToBatchTextProcessingRequest(
                    textArray, client.getSessionId().toString(), requestId);

                // 2. 배치로 한번에 처리
                ProcessingResult result = processingOrchestrator.processSync(batchRequest);

                // 3. 처리 결과를 ACK 응답으로 전송
                if (result.isSuccess()) {
                    ackSender.sendAckData(convertToClientResponse(result));
                    log.info("배치 텍스트 분석 완료 - 요청 ID: {}, 텍스트 수: {}, 소요시간: {}ms",
                        requestId, batchRequest.getTextCount(), result.getProcessingTimeMs());
                } else {
                    ackSender.sendAckData(createErrorResponse(result.getErrorInfo()));
                    log.warn("배치 텍스트 분석 실패 - 요청 ID: {}, 오류: {}",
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
     * 배열 텍스트 데이터를 배치 TextProcessingRequest로 변환
     * TODO: 개발자 D가 실제 JSON 파싱 로직 구현
     */
    private TextProcessingRequest convertToBatchTextProcessingRequest(
        List<Map<String, Object>> textArray, String sessionId, String requestId) {

        List<TextProcessingRequest.TextData> textDataList = new ArrayList<>();
        ProcessingRequest.Priority batchPriority = ProcessingRequest.Priority.NORMAL;
        String batchPageUrl = null;

        // 각 텍스트 데이터를 TextData 객체로 변환
        for (Map<String, Object> textItem : textArray) {
            String elementId = (String) textItem.get("elementId");
            String content = (String) textItem.get("content");
            String pageUrl = (String) textItem.get("pageUrl");
            Map<String, Object> elementMetadata = (Map<String, Object>) textItem.get("elementMetadata");

            // 첫 번째 텍스트의 pageUrl을 배치 전체의 pageUrl로 사용
            if (batchPageUrl == null) {
                batchPageUrl = pageUrl;
            }

            // 우선순위 판별 - 하나라도 HIGH면 배치 전체를 HIGH로
            ProcessingRequest.Priority itemPriority = determineTextPriority(elementMetadata);
            if (itemPriority == ProcessingRequest.Priority.HIGH) {
                batchPriority = ProcessingRequest.Priority.HIGH;
            }

            TextProcessingRequest.TextData textData = TextProcessingRequest.TextData.builder()
                .elementId(elementId)
                .content(content)
                .pageUrl(pageUrl)
                .elementMetadata(elementMetadata)
                .build();

            textDataList.add(textData);
        }

        return TextProcessingRequest.builder()
            .requestId(requestId)
            .priority(batchPriority)
            .timestamp(LocalDateTime.now())
            .sessionId(sessionId)
            .elementId("batch_" + requestId) // 배치 요청임을 나타내는 elementId
            .pageUrl(batchPageUrl)
            .textDataList(textDataList)
            .build();
    }

    /**
     * 텍스트 우선순위 판별
     * TODO: 개발자 D가 뷰포트 여부 확인 로직 구현
     */
    private ProcessingRequest.Priority determineTextPriority(Map<String, Object> elementMetadata) {
        // TODO: elementMetadata에서 뷰포트 내 여부 확인
        // 예: elementMetadata.get("inViewport") 등
        return ProcessingRequest.Priority.NORMAL; // 임시 구현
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