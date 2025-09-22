package backend.SSAFY_PTJ2.adapter.api.socketio;

import backend.SSAFY_PTJ2.application.ProcessingOrchestrator;
import backend.SSAFY_PTJ2.domain.common.dto.ImageProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingResult;
import com.corundumstudio.socketio.SocketIOServer;
import com.corundumstudio.socketio.listener.DataListener;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import jakarta.annotation.PostConstruct;
import java.time.LocalDateTime;
import java.util.*;

/**
 * 이미지 필터링 관련 Socket.IO 이벤트 핸들러 - 개발자 D 담당
 *
 * 변경사항:
 * - 기존 비동기 처리 → 동기 처리로 변경
 * - ProcessingOrchestrator를 통한 통합 처리 플로우 사용
 * - Notion 명세 기준 이벤트명 사용 (image-analysis)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ImageFilterHandler {

    private final SocketIOServer socketIOServer;
    private final ProcessingOrchestrator processingOrchestrator;

    @PostConstruct
    public void registerEventListeners() {
        registerImageAnalysisListener();
    }

    /**
     * image-analysis 이벤트 리스너 등록
     * 이미지 컨텐츠 AI 분석 요청을 동기적으로 처리합니다.
     */
    private void registerImageAnalysisListener() {
        DataListener<Object> onImageAnalysis = (client, data, ackSender) -> {
            String requestId = UUID.randomUUID().toString();
            log.info("이미지 분석 요청 수신 - 요청 ID: {}, 세션: {}", requestId, client.getSessionId());

            try {
                // 1. 배열 데이터를 하나의 배치 ImageProcessingRequest로 변환
                List<Map<String, Object>> imageArray = (List<Map<String, Object>>) data;

                ImageProcessingRequest batchRequest = convertToBatchImageProcessingRequest(
                    imageArray, client.getSessionId().toString(), requestId);

                // 2. 배치로 한번에 처리
                ProcessingResult result = processingOrchestrator.processSync(batchRequest);

                // 3. 처리 결과를 ACK 응답으로 전송
                if (result.isSuccess()) {
                    ackSender.sendAckData(convertToClientResponse(result));
                    log.info("배치 이미지 분석 완료 - 요청 ID: {}, 이미지 수: {}, 소요시간: {}ms",
                        requestId, batchRequest.getImageCount(), result.getProcessingTimeMs());
                } else {
                    ackSender.sendAckData(createErrorResponse(result.getErrorInfo()));
                    log.warn("배치 이미지 분석 실패 - 요청 ID: {}, 오류: {}",
                        requestId, result.getErrorInfo().getErrorMessage());
                }

            } catch (Exception e) {
                log.error("이미지 분석 핸들러 오류 - 요청 ID: {}", requestId, e);
                ackSender.sendAckData(createErrorResponse("SV102", "서버 내부 오류", "시스템"));
            }
        };

        socketIOServer.addEventListener("image-analysis", Object.class, onImageAnalysis);
    }

    /**
     * 배열 이미지 데이터를 배치 ImageProcessingRequest로 변환
     * TODO: 개발자 D가 실제 JSON 파싱 로직 구현
     */
    private ImageProcessingRequest convertToBatchImageProcessingRequest(
        List<Map<String, Object>> imageArray, String sessionId, String requestId) {

        List<ImageProcessingRequest.ImageData> imageDataList = new ArrayList<>();
        ProcessingRequest.Priority batchPriority = ProcessingRequest.Priority.NORMAL;
        String batchPageUrl = null;

        // 각 이미지 데이터를 ImageData 객체로 변환
        for (Map<String, Object> imageItem : imageArray) {
            String elementId = (String) imageItem.get("elementId");
            Object imageDataObj = imageItem.get("imageData");
            String mimeType = (String) imageItem.get("mimeType");
            Number sizeNumber = (Number) imageItem.get("size");
            long size = sizeNumber != null ? sizeNumber.longValue() : 0L;
            String pageUrl = (String) imageItem.get("pageUrl");
            Map<String, Object> imageMetadata = (Map<String, Object>) imageItem.get("imageMetadata");

            // 첫 번째 이미지의 pageUrl을 배치 전체의 pageUrl로 사용
            if (batchPageUrl == null) {
                batchPageUrl = pageUrl;
            }

            // 우선순위 판별 - 하나라도 HIGH면 배치 전체를 HIGH로
            ProcessingRequest.Priority itemPriority = determineImagePriority(imageMetadata);
            if (itemPriority == ProcessingRequest.Priority.HIGH) {
                batchPriority = ProcessingRequest.Priority.HIGH;
            }

            // 파일명 생성
            String fileName = elementId + getFileExtension(mimeType);

            ImageProcessingRequest.ImageData imageData = ImageProcessingRequest.ImageData.builder()
                .data((byte[]) imageDataObj)
                .mimeType(mimeType)
                .fileName(fileName)
                .size(size)
                .elementId(elementId)
                .metadata(imageMetadata)
                .build();

            imageDataList.add(imageData);
        }

        return ImageProcessingRequest.builder()
            .requestId(requestId)
            .priority(batchPriority)
            .timestamp(LocalDateTime.now())
            .sessionId(sessionId)
            .elementId("batch_" + requestId) // 배치 요청임을 나타내는 elementId
            .pageUrl(batchPageUrl)
            .imageDataList(imageDataList)
            .build();
    }

    /**
     * 이미지 우선순위 판별
     * TODO: 개발자 D가 뷰포트 여부 확인 로직 구현
     */
    private ProcessingRequest.Priority determineImagePriority(Map<String, Object> imageMetadata) {
        // TODO: imageMetadata에서 뷰포트 내 여부 확인
        // 예: imageMetadata.get("inViewport") 등
        return ProcessingRequest.Priority.NORMAL; // 임시 구현
    }

    /**
     * MIME 타입에 따른 파일 확장자 반환
     */
    private String getFileExtension(String mimeType) {
        return switch (mimeType) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/gif" -> ".gif";
            case "image/webp" -> ".webp";
            case "image/avif" -> ".avif";
            case "image/bmp" -> ".bmp";
            case "image/tiff" -> ".tiff";
            case "image/x-icon" -> ".ico";
            default -> ".jpg";
        };
    }

    /**
     * ProcessingResult를 클라이언트 응답 형식으로 변환
     * TODO: 개발자 D가 클라이언트 응답 스펙에 맞게 구현
     */
    private Object convertToClientResponse(ProcessingResult result) {
        // TODO: Notion 명세에 맞는 응답 형식으로 변환
        // - 혐오 이미지 감지 여부
        // - 카테고리별 분류 결과
        // - 신뢰도 점수 등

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