package backend.SSAFY_PTJ2.domain.textfilter.dto;

import lombok.Builder;
import lombok.Getter;

import java.util.List;
import java.util.Map;

/**
 * 텍스트 AI 컨테이너 요청 DTO - 개발자 B 담당
 *
 * 외부 텍스트 AI 컨테이너(/filter_page)와의 HTTP 통신에 사용되는 요청 DTO입니다.
 * JSON 형태로 다중 텍스트 요소를 배치 전송합니다.
 */
@Getter
@Builder
public class TextAIRequest {

    /**
     * 분석 대상 페이지 URL
     */
    private final String pageUrl;

    /**
     * 텍스트 요소 목록
     */
    private final List<TextElement> textElements;

    /**
     * 사용자 텍스트 필터 설정
     * key: 혐오 카테고리 코드 (IN, VI, PO, AD, SE)
     * value: 해당 카테고리 필터링 사용 여부
     */
    private final Map<String, Boolean> textFilterCategory;

    /**
     * 분류 임계값 (선택적, Query Parameter)
     * 기본값: 0.5
     */
    private final Double threshold;

    /**
     * 텍스트 요소 정보
     */
    @Getter
    @Builder
    public static class TextElement {

        /**
         * 요소 식별자 (DOM elementId)
         */
        private final String elementId;

        /**
         * 해당 요소의 텍스트 목록
         */
        private final List<TextData> texts;
    }

    /**
     * 개별 텍스트 데이터
     */
    @Getter
    @Builder
    public static class TextData {

        /**
         * 텍스트 내용
         */
        private final String text;

        /**
         * 텍스트 시작 인덱스 (전체 요소 내에서)
         */
        private final int sIdx;

        /**
         * 텍스트 종료 인덱스 (전체 요소 내에서)
         */
        private final int eIdx;
    }
}