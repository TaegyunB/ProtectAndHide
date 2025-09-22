package backend.SSAFY_PTJ2.domain.textfilter.dto;

import lombok.Builder;
import lombok.Getter;

import java.util.List;
import java.util.Map;

/**
 * 텍스트 AI 컨테이너 응답 DTO - 개발자 B 담당
 *
 * 외부 텍스트 AI 컨테이너(/filter_page)로부터 받는 응답 DTO입니다.
 * 배치로 전송한 텍스트들의 혐오 표현 분석 결과를 포함합니다.
 */
@Getter
@Builder
public class TextAIResponse {

    /**
     * API 성공 여부
     */
    private final boolean isSuccess;

    /**
     * 응답 코드 (예: "COMMON200")
     */
    private final String code;

    /**
     * 오류 메시지 (실패 시)
     */
    private final String message;

    /**
     * 분석 결과 데이터
     */
    private final TextAnalysisResult result;

    /**
     * 텍스트 분석 결과
     */
    @Getter
    @Builder
    public static class TextAnalysisResult {

        /**
         * 필터링된 텍스트 정보 목록
         */
        private final List<BlurredTextInfo> blurredTextsInfo;
    }

    /**
     * 필터링된 텍스트 요소 정보
     */
    @Getter
    @Builder
    public static class BlurredTextInfo {

        /**
         * 요소 식별자 (요청 시 elementId와 동일)
         */
        private final String elementId;

        /**
         * 필터링된 텍스트 인덱스 범위 목록
         * 시작 인덱스 기준으로 정렬되어 제공됨
         */
        private final List<FilteredIndex> filteredIndexes;
    }

    /**
     * 혐오 표현이 감지된 텍스트 범위 정보
     */
    @Getter
    @Builder
    public static class FilteredIndex {

        /**
         * 혐오 표현 시작 인덱스
         */
        private final int sIdx;

        /**
         * 혐오 표현 종료 인덱스
         */
        private final int eIdx;

        /**
         * 감지된 혐오 카테고리 목록
         * 예: ["SE", "IN"]
         */
        private final List<String> detectedLabels;

        /**
         * 각 혐오 카테고리별 신뢰도
         * key: 카테고리 코드 (IN, VI, PO, AD, SE, CLEAN)
         * value: 신뢰도 (0.0 ~ 1.0)
         */
        private final Map<String, Double> confidence;
    }
}