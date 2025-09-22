package backend.SSAFY_PTJ2.domain.common.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * 텍스트 분석 처리 요청 DTO
 * Socket.io에서 받은 텍스트 데이터를 타입 안전하게 처리
 */
@Getter
public class TextProcessingRequest extends ProcessingRequest {

    /**
     * 분석할 텍스트 내용
     * 실제 혐오 여부를 분석할 텍스트 데이터
     */
    private final String textContent;

    /**
     * Socket.io에서 받은 원본 데이터
     * 디버깅 및 로깅 목적
     */
    private final Map<String, Object> originalData;

    @Builder
    public TextProcessingRequest(String requestId, Priority priority, LocalDateTime timestamp,
                               String sessionId, String elementId, String pageUrl,
                               String textContent, Map<String, Object> originalData) {
        super(requestId, RequestType.TEXT_ANALYSIS, priority, timestamp, sessionId, elementId, pageUrl);
        this.textContent = textContent;
        this.originalData = originalData;
    }

    /**
     * 텍스트 길이 검증
     */
    public boolean isValidLength() {
        return textContent != null && !textContent.trim().isEmpty() && textContent.length() <= 10000;
    }

    /**
     * 텍스트 내용이 비어있지 않은지 확인
     */
    public boolean hasContent() {
        return textContent != null && !textContent.trim().isEmpty();
    }

    /**
     * 텍스트 길이 (문자 수)
     */
    public int getContentLength() {
        return textContent != null ? textContent.length() : 0;
    }
}