package backend.SSAFY_PTJ2.domain.common.dto;

import lombok.Builder;
import lombok.Getter;

import java.util.List;
import java.util.Map;

/**
 * AI 분석 결과 DTO
 * AI 컨테이너로부터 받은 원시 분석 결과를 담는 구조
 */
@Getter
@Builder
public class AnalysisResult {

    /**
     * 분석 성공 여부
     */
    private final boolean success;

    /**
     * 혐오 컨텐츠 감지 여부
     */
    private final boolean isHateful;

    /**
     * 신뢰도 점수 (0.0 ~ 1.0)
     */
    private final double confidenceScore;

    /**
     * 감지된 혐오 카테고리들
     */
    private final List<String> detectedCategories;

    /**
     * 텍스트 분석 시: 혐오 표현이 감지된 텍스트 범위들
     */
    private final List<TextRange> hatefulRanges;

    /**
     * 이미지 분석 시: 감지된 혐오 요소들의 영역 정보
     */
    private final List<ImageRegion> hatefulRegions;

    /**
     * AI 모델이 제공하는 추가 메타데이터
     */
    private final Map<String, Object> additionalData;

    /**
     * 텍스트 내 혐오 표현 범위 정보
     */
    @Getter
    @Builder
    public static class TextRange {
        private final int startIndex;  // 시작 인덱스
        private final int endIndex;    // 종료 인덱스
        private final String category; // 혐오 카테고리
        private final double score;    // 해당 범위의 신뢰도
    }

    /**
     * 이미지 내 혐오 요소 영역 정보
     */
    @Getter
    @Builder
    public static class ImageRegion {
        private final int x;           // X 좌표
        private final int y;           // Y 좌표
        private final int width;       // 너비
        private final int height;      // 높이
        private final String category; // 혐오 카테고리
        private final double score;    // 해당 영역의 신뢰도
    }
}