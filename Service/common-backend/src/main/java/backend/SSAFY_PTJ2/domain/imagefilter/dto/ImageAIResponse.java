package backend.SSAFY_PTJ2.domain.imagefilter.dto;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/**
 * 이미지 AI 컨테이너 응답 DTO - 개발자 B 담당
 *
 * 외부 이미지 AI 컨테이너(/predict/batch)로부터 받는 응답 DTO입니다.
 * 배치로 전송한 이미지들의 분석 결과를 포함합니다.
 */
@Getter
@Builder
public class ImageAIResponse {

    /**
     * 배치 이미지 분석 결과 목록
     */
    private final List<ImageAnalysisResult> results;

    /**
     * 이미지 처리 통계
     */
    private final ImageCount imageCount;

    /**
     * 개별 이미지 분석 결과
     */
    @Getter
    @Builder
    public static class ImageAnalysisResult {

        /**
         * 클라이언트에서 제공한 식별자 (요청 시 id와 동일)
         */
        private final String id;

        /**
         * 파일명
         */
        private final String filename;

        /**
         * AI가 분류한 혐오 카테고리 라벨
         * 가능한 값: "crime", "gore", "normal" 등
         */
        private final String label;

        /**
         * 분류 신뢰도 (0.0 ~ 1.0)
         */
        private final double prob;
    }

    /**
     * 이미지 처리 통계
     */
    @Getter
    @Builder
    public static class ImageCount {

        /**
         * 성공적으로 처리된 이미지 수
         */
        private final int processedImages;

        /**
         * 처리 실패한 이미지 수 (다운로드 실패, 형식 오류 등)
         */
        private final int skippedImages;
    }
}