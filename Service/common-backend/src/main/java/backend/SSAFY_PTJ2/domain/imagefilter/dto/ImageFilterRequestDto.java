package backend.SSAFY_PTJ2.domain.imagefilter.dto;

import backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

import java.util.Map;

/**
 * 이미지 필터링 요청 DTO
 * Socket.IO 이벤트: "image_filter_request"
 *
 * 브라우저 확장프로그램에서 전송되는 이미지 데이터 구조:
 * - imageData: Blob 객체 형태의 바이너리 이미지 데이터
 * - elementId: 웹페이지 내 이미지 요소의 고유 ID
 * - pageUrl: 이미지가 포함된 웹페이지 URL
 * - imageMetadata: 이미지 메타정보 (크기, alt 텍스트, 원본 URL 등)
 */
@Data
@SuperBuilder
@NoArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class ImageFilterRequestDto extends CommonSocketDto {

    /**
     * 웹페이지 내 이미지 요소의 고유 ID
     * 브라우저 확장프로그램에서 생성하는 식별자
     */
    private String elementId;

    /**
     * Blob 형태의 이미지 바이너리 데이터
     * Socket.IO에서 ArrayBuffer로 전송됨
     */
    private byte[] imageData;

    /**
     * 이미지 MIME 타입 (image/jpeg, image/png 등)
     */
    private String mimeType;

    /**
     * 이미지 파일 크기 (바이트)
     */
    private long size;

    /**
     * 이미지가 포함된 웹페이지 URL
     */
    private String pageUrl;

    /**
     * 이미지 메타정보
     */
    private ImageMetadata imageMetadata;

    /**
     * 필터 타입 (INAPPROPRIATE, VIOLENCE, ADULT 등)
     */
    private FilterType filterType;

    /**
     * 필터링 강도 (LOW, MEDIUM, HIGH)
     */
    private FilterLevel filterLevel;

    /**
     * 추가 필터링 옵션
     */
    private Map<String, Object> filterOptions;

    /**
     * 이미지 메타정보 내부 클래스
     */
    @Data
    @SuperBuilder
    @NoArgsConstructor
    public static class ImageMetadata {
        /**
         * 이미지 너비 (픽셀)
         */
        private int width;

        /**
         * 이미지 높이 (픽셀)
         */
        private int height;

        /**
         * 이미지 alt 속성 텍스트
         */
        private String alt;

        /**
         * 이미지 원본 URL (src 속성)
         */
        private String src;
    }

    /**
     * 이미지 필터 타입 열거형
     */
    public enum FilterType {
        INAPPROPRIATE,  // 부적절한 이미지
        VIOLENCE,       // 폭력적 이미지
        ADULT,          // 성인 콘텐츠
        SPAM,           // 스팸성 이미지
        ALL             // 전체 필터링
    }

    /**
     * 필터링 강도 열거형
     */
    public enum FilterLevel {
        LOW,    // 낮은 강도
        MEDIUM, // 중간 강도
        HIGH    // 높은 강도
    }
}