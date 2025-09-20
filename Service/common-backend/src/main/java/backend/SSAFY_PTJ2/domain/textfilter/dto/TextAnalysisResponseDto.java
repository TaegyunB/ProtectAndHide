package backend.SSAFY_PTJ2.domain.textfilter.dto;

import backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

import java.util.List;
import java.util.Map;

/**
 * 텍스트 분석 응답 DTO
 * Socket.IO 이벤트: "text_filter_response"
 */
@Data
@SuperBuilder
@NoArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class TextAnalysisResponseDto extends CommonSocketDto {

    /**
     * 원본 텍스트
     */
    private String originalText;

    /**
     * 필터링된 텍스트 (욕설 마스킹 등)
     */
    private String filteredText;

    /**
     * 감지된 문제점들
     */
    private List<DetectedIssue> detectedIssues;

    /**
     * 분석 결과 점수 (0.0 ~ 1.0)
     */
    private Double confidenceScore;

    /**
     * 추가 분석 결과 메타데이터
     */
    private Map<String, Object> analysisResults;

    /**
     * 검출된 문제점 정보
     */
    @Data
    @SuperBuilder
    @NoArgsConstructor
    public static class DetectedIssue {
        private IssueType type;
        private String description;
        private Integer startPosition;
        private Integer endPosition;
        private Double severity;
    }

    /**
     * 문제점 타입 열거형
     */
    public enum IssueType {
        PROFANITY,      // 욕설
        HATE_SPEECH,    // 혐오 발언
        SPAM,           // 스팸
        INAPPROPRIATE   // 부적절한 내용
    }
}