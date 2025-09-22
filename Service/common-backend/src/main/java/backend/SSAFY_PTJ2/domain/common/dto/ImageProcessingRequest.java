package backend.SSAFY_PTJ2.domain.common.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * 이미지 분석 처리 요청 DTO
 * Socket.io에서 받은 이미지 데이터를 타입 안전하게 처리
 */
@Getter
public class ImageProcessingRequest extends ProcessingRequest {

    /**
     * 이미지 바이너리 데이터
     * Socket.io에서 받은 원본 Blob 데이터 (byte[] 형태)
     * AI 클라이언트에서 form-data로 직접 전송 가능
     */
    private final byte[] imageData;

    /**
     * 이미지 MIME 타입
     * 예: "image/jpeg", "image/png", "image/gif", "image/webp"
     */
    private final String mimeType;

    /**
     * form-data 전송시 사용할 파일명
     * 예: "img_456.jpg", "banner_123.png"
     */
    private final String fileName;

    /**
     * 이미지 크기 (바이트)
     */
    private final long size;

    /**
     * 이미지 메타정보
     * width, height, alt, src 등 DOM 요소 정보
     */
    private final Map<String, Object> imageMetadata;

    @Builder
    public ImageProcessingRequest(String requestId, Priority priority, LocalDateTime timestamp,
                                String sessionId, String elementId, String pageUrl,
                                byte[] imageData, String mimeType, String fileName, long size,
                                Map<String, Object> imageMetadata) {
        super(requestId, RequestType.IMAGE_ANALYSIS, priority, timestamp, sessionId, elementId, pageUrl);
        this.imageData = imageData;
        this.mimeType = mimeType;
        this.fileName = fileName;
        this.size = size;
        this.imageMetadata = imageMetadata;
    }

    /**
     * 파일 확장자 추출
     */
    public String getFileExtension() {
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
     * 이미지 크기 검증 (1MB 이하)
     */
    public boolean isValidSize() {
        return size <= 1024 * 1024; // 1MB
    }

    /**
     * 지원하는 이미지 형식인지 확인
     */
    public boolean isSupportedFormat() {
        return mimeType != null && (
            mimeType.equals("image/jpeg") ||
            mimeType.equals("image/png") ||
            mimeType.equals("image/gif") ||
            mimeType.equals("image/webp") ||
            mimeType.equals("image/avif") ||
            mimeType.equals("image/bmp") ||
            mimeType.equals("image/tiff") ||
            mimeType.equals("image/x-icon")
        );
    }
}