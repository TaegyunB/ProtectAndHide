package backend.SSAFY_PTJ2.domain.imagefilter.converter;

import backend.SSAFY_PTJ2.domain.common.dto.AnalysisResult;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageAIResponse;
import backend.SSAFY_PTJ2.domain.imagefilter.ImageLabels;

/**
 * 이미지 AI 응답 변환 인터페이스 - 개발자 B 담당
 *
 * 외부 이미지 AI 컨테이너의 응답 DTO를 내부 AnalysisResult로 변환합니다.
 */
public interface ImageAnalysisConverter {

    /**
     * 이미지 AI 컨테이너 응답을 AnalysisResult로 변환
     *
     * TODO: 개발자 B 구현 사항
     * 1. ImageAIResponse.results를 AnalysisResult.imageResults로 변환
     * 2. 혐오 카테고리 라벨을 기준으로 isHateful 판단 (label != "normal")
     * 3. confidence score 매핑 (prob 필드 사용)
     * 4. 처리 통계 생성 (processedImages, skippedImages 활용)
     * 5. 혐오 카테고리 표준화 (CR -> CRIME, GO -> GORE 등)
     *
     * @param imageAIResponse 이미지 AI 컨테이너 응답
     * @return 변환된 분석 결과
     * @throws ConversionException 변환 중 오류 발생 시
     */
    AnalysisResult convertToAnalysisResult(ImageAIResponse imageAIResponse) throws ConversionException;

    /**
     * 이미지 혐오 카테고리 라벨 표준화 (enum 변환용)
     *
     * TODO: 개발자 B 구현
     * AI 컨테이너의 라벨을 ImageLabels enum으로 변환
     * - "crime" -> ImageLabels.CRIME
     * - "gore" -> ImageLabels.GORE
     * - "normal" -> null (혐오 아님)
     *
     * @param aiLabel AI 컨테이너의 라벨
     * @return ImageLabels enum (혐오 아닌 경우 null)
     */
    ImageLabels convertToImageLabel(String aiLabel);

    /**
     * 이미지 혐오 카테고리 라벨 표준화 (String 변환용)
     * AnalysisResult의 detectedCategories에 사용
     *
     * @param aiLabel AI 컨테이너의 라벨
     * @return 표준화된 혐오 카테고리 문자열 (혐오 아닌 경우 null)
     */
    default String standardizeHateCategory(String aiLabel) {
        ImageLabels label = convertToImageLabel(aiLabel);
        return label != null ? label.name() : null;
    }

    /**
     * 혐오 여부 판단
     *
     * @param aiLabel AI 컨테이너의 라벨
     * @return 혐오 컨텐츠 여부
     */
    default boolean isHatefulContent(String aiLabel) {
        return aiLabel != null && !"normal".equalsIgnoreCase(aiLabel);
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