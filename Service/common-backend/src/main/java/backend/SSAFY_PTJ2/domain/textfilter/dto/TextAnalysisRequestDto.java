package backend.SSAFY_PTJ2.domain.textfilter.dto;

import backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

import java.util.Map;

/**
 * 텍스트 분석 요청 DTO
 * Socket.IO 이벤트: "text-analysis"
 */
@Data
@SuperBuilder
@NoArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class TextAnalysisRequestDto extends CommonSocketDto {

    /**
     * 분석할 텍스트 내용
     */
    private String content;

    /**
     * 분석 타입 (PROFANITY, SENTIMENT, KEYWORD 등)
     */
    private AnalysisType analysisType;

    /**
     * 언어 코드 (ko, en 등)
     */
    private String language;

    /**
     * 추가 옵션 (필터링 강도, 키워드 목록 등)
     */
    private Map<String, Object> options;

    /**
     * 텍스트 분석 타입 열거형
     */
    public enum AnalysisType {
        PROFANITY,  // 욕설 필터링
        SENTIMENT,  // 감정 분석
        KEYWORD,    // 키워드 추출
        SPAM,       // 스팸 탐지
        ALL         // 전체 분석
    }
}