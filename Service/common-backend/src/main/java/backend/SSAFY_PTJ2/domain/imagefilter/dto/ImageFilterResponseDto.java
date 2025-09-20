package backend.SSAFY_PTJ2.domain.imagefilter.dto;

import backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

import java.util.List;
import java.util.Map;

/**
 * 이미지 필터링 응답 DTO
 * Socket.IO 이벤트: "image_filter_response"
 */
@Data
@SuperBuilder
@NoArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class ImageFilterResponseDto extends CommonSocketDto {

    /**
     * 원본 이미지 파일명
     */
    private String originalFileName;

    /**
     * 필터링 결과 (ALLOWED, BLOCKED, MODIFIED)
     */
    private FilterResult result;

    /**
     * 필터링된 이미지 데이터 (수정된 경우)
     */
    private String filteredImageData;

    /**
     * 검출된 문제점들
     */
    private List<DetectedViolation> violations;

    /**
     * 신뢰도 점수 (0.0 ~ 1.0)
     */
    private Double confidenceScore;

    /**
     * 상세 분석 결과
     */
    private Map<String, Object> analysisDetails;

    /**
     * 필터링 결과 열거형
     */
    public enum FilterResult {
        ALLOWED,    // 허용됨
        BLOCKED,    // 차단됨
        MODIFIED    // 수정됨
    }

    /**
     * 검출된 위반 사항
     */
    @Data
    @SuperBuilder
    @NoArgsConstructor
    public static class DetectedViolation {
        private ViolationType type;
        private String description;
        private Double confidence;
        private BoundingBox location;
    }

    /**
     * 위반 타입 열거형
     */
    public enum ViolationType {
        INAPPROPRIATE_CONTENT,  // 부적절한 콘텐츠
        VIOLENCE,              // 폭력성
        ADULT_CONTENT,         // 성인 콘텐츠
        SPAM                   // 스팸
    }

    /**
     * 이미지 내 위치 정보
     */
    @Data
    @SuperBuilder
    @NoArgsConstructor
    public static class BoundingBox {
        private Integer x;
        private Integer y;
        private Integer width;
        private Integer height;
    }
}