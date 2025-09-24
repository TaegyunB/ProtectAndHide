package backend.SSAFY_PTJ2.domain.textfilter.dto;

import lombok.*;
import lombok.extern.jackson.Jacksonized;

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
@Jacksonized
@AllArgsConstructor
@NoArgsConstructor(access = AccessLevel.PRIVATE)
public class TextAIResponse {

    private boolean isSuccess;  // API 성공 여부
    private String code;  // 응답 코드
    private String message;  // 오류 메시지(실패 시)
    private TextAnalysisResult result;  // 분석 결과 데이터


    /**
     * 텍스트 분석 결과
     */
    @Getter
    @Builder
    @Jacksonized
    @AllArgsConstructor
    @NoArgsConstructor(access = AccessLevel.PRIVATE)
    public static class TextAnalysisResult {

        private List<BlurredTextInfo> blurredTextsInfo;  // 필터링된 텍스트 정보 목록
    }

    /**
     * 필터링된 텍스트 요소 정보
     */
    @Getter
    @Builder
    @Jacksonized
    @AllArgsConstructor
    @NoArgsConstructor(access = AccessLevel.PRIVATE)
    public static class BlurredTextInfo {

        private String elementId;  // 요소 식별자
        private List<FilteredIndex> filteredIndexes;  // 필터링된 텍스트 인덱스 범위 목록
    }

    /**
     * 혐오 표현이 감지된 텍스트 범위 정보
     */
    @Getter
    @Builder
    @Jacksonized
    @AllArgsConstructor
    @NoArgsConstructor(access = AccessLevel.PRIVATE)
    public static class FilteredIndex {

        private int sIdx;  // 혐어 표현 시작 인덱스
        private int eIdx;  // 혐오 표현 종료 인덱스
        private List<String> detectedLabels;  // 감지된 혐오 카테고리 목록

        /**
         * 각 혐오 카테고리별 신뢰도
         * key: 카테고리 코드 (IN, VI, PO, AD, SE, CLEAN)
         * value: 신뢰도 (0.0 ~ 1.0)
         */
        private Map<String, Double> confidence;
    }
}