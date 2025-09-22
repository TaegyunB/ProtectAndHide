package backend.SSAFY_PTJ2.domain.common.dto;

import lombok.Builder;
import lombok.Getter;

import java.util.List;
import java.util.Map;

/**
 * AI 분석 결과 DTO
 * AI 컨테이너로부터 받은 배치 분석 결과를 담는 구조
 *
 * 배치 처리 지원:
 * - 이미지: 여러 이미지의 분석 결과를 imageResults에 저장
 * - 텍스트: 여러 텍스트 요소의 분석 결과를 textResults에 저장
 */
@Getter
@Builder
public class AnalysisResult {

    /**
     * 분석 성공 여부
     */
    private final boolean success;

    /**
     * 요청 타입 (IMAGE_ANALYSIS 또는 TEXT_ANALYSIS)
     */
    private final String analysisType;

    /**
     * 이미지 배치 분석 결과 (이미지 분석 시만 사용)
     */
    private final List<ImageAnalysisItem> imageResults;

    /**
     * 텍스트 배치 분석 결과 (텍스트 분석 시만 사용)
     */
    private final List<TextAnalysisItem> textResults;

    /**
     * 처리 통계 정보
     */
    private final ProcessingStats processingStats;

    /**
     * AI 모델이 제공하는 추가 메타데이터
     */
    private final Map<String, Object> additionalData;

    /**
     * 개별 이미지 분석 결과
     */
    @Getter
    @Builder
    public static class ImageAnalysisItem {

        /**
         * 이미지 식별자 (elementId)
         */
        private final String imageId;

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
         * 감지된 혐오 요소들의 영역 정보
         */
        private final List<ImageRegion> hatefulRegions;
    }

    /**
     * 개별 텍스트 분석 결과
     */
    @Getter
    @Builder
    public static class TextAnalysisItem {

        /**
         * 텍스트 요소 식별자 (elementId)
         */
        private final String elementId;

        /**
         * 혐오 표현이 감지된 텍스트 범위들
         */
        private final List<TextRange> hatefulRanges;
    }

    /**
     * 처리 통계
     */
    @Getter
    @Builder
    public static class ProcessingStats {

        /**
         * 총 처리 요청 수 (이미지 또는 텍스트 요소 수)
         */
        private final int totalRequested;

        /**
         * 성공적으로 처리된 수
         */
        private final int successfullyProcessed;

        /**
         * 처리 실패한 수
         */
        private final int failed;

        /**
         * 혐오 컨텐츠로 분류된 수
         */
        private final int hatefulCount;
    }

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