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
 */
@Data
@SuperBuilder
@NoArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class ImageFilterRequestDto extends CommonSocketDto {

    /**
     * Base64 인코딩된 이미지 데이터
     */
    private String imageData;

    /**
     * 이미지 파일명
     */
    private String fileName;

    /**
     * 이미지 MIME 타입
     */
    private String mimeType;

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