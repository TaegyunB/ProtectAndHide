package backend.SSAFY_PTJ2.domain.textfilter.converter;

import backend.SSAFY_PTJ2.domain.common.dto.AnalysisResult;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAIResponse;
import backend.SSAFY_PTJ2.domain.textfilter.TextLabels;

/**
 * 텍스트 AI 응답 변환 인터페이스 - 개발자 B 담당
 *
 * 외부 텍스트 AI 컨테이너의 응답 DTO를 내부 AnalysisResult로 변환합니다.
 */
public interface TextAnalysisConverter {

    /**
     * 텍스트 AI 컨테이너 응답을 AnalysisResult로 변환
     *
     * TODO: 개발자 B 구현 사항
     * 1. TextAIResponse.result.blurredTextsInfo를 AnalysisResult.textResults로 변환
     * 2. FilteredIndex를 TextRange로 매핑
     * 3. 혐오 카테고리 표준화 (IN -> INSULT, SE -> SEXUAL 등)
     * 4. confidence 정보를 기반으로 신뢰도 계산
     * 5. 처리 통계 생성 (요소별 혐오 감지 여부 집계)
     * 6. API 응답 상태 확인 (isSuccess, code 검증)
     *
     * @param textAIResponse 텍스트 AI 컨테이너 응답
     * @return 변환된 분석 결과
     * @throws ConversionException 변환 중 오류 발생 시
     */
    AnalysisResult convertToAnalysisResult(TextAIResponse textAIResponse) throws ConversionException;

    /**
     * 텍스트 혐오 카테고리 라벨 표준화 (enum 변환용)
     *
     * TODO: 개발자 B 구현
     * AI 컨테이너의 라벨을 TextLabels enum으로 변환
     * - "IN" -> TextLabels.INSULT (욕/비난)
     * - "VI" -> TextLabels.VIOLENCE (폭력)
     * - "PO" -> TextLabels.POLITICS (정치)
     * - "AD" -> TextLabels.AD (광고/봇)
     * - "SE" -> TextLabels.SEXUAL (성적 콘텐츠)
     * - "CLEAN" -> null (혐오 아님)
     *
     * @param aiLabel AI 컨테이너의 라벨
     * @return TextLabels enum (혐오 아닌 경우 null)
     */
    TextLabels convertToTextLabel(String aiLabel);

    /**
     * 텍스트 혐오 카테고리 라벨 표준화 (String 변환용)
     * AnalysisResult의 detectedCategories에 사용
     *
     * @param aiLabel AI 컨테이너의 라벨
     * @return 표준화된 혐오 카테고리 문자열 (혐오 아닌 경우 null)
     */
    default String standardizeHateCategory(String aiLabel) {
        TextLabels label = convertToTextLabel(aiLabel);
        return label != null ? label.name() : null;
    }

    /**
     * 신뢰도 점수 계산
     *
     * TODO: 개발자 B 구현
     * FilteredIndex의 confidence Map에서 감지된 카테고리들의
     * 최대 신뢰도 또는 평균 신뢰도를 계산
     *
     * @param filteredIndex 필터링된 인덱스 정보
     * @return 계산된 신뢰도 (0.0 ~ 1.0)
     */
    double calculateConfidenceScore(TextAIResponse.FilteredIndex filteredIndex);

    /**
     * API 응답 유효성 검증
     *
     * @param textAIResponse AI 응답
     * @return 유효한 응답 여부
     */
    default boolean isValidResponse(TextAIResponse textAIResponse) {
        return textAIResponse != null &&
               textAIResponse.isSuccess() &&
               "COMMON200".equals(textAIResponse.getCode());
    }

    /**
     * 변환 예외 클래스
     */
    class ConversionException extends Exception {
        public ConversionException(String message) {
            super(message);
        }

        public ConversionException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}