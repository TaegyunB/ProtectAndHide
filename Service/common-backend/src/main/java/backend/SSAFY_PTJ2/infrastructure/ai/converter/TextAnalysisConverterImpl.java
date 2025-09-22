package backend.SSAFY_PTJ2.infrastructure.ai.converter;

import backend.SSAFY_PTJ2.domain.common.dto.AnalysisResult;
import backend.SSAFY_PTJ2.domain.textfilter.converter.TextAnalysisConverter;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAIResponse;
import backend.SSAFY_PTJ2.domain.textfilter.TextLabels;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * 텍스트 분석 변환기 구현체 - 개발자 B 담당
 *
 * TODO 개발자 B 구현 사항:
 * 1. TextAIResponse를 AnalysisResult로 변환하는 실제 로직 구현
 * 2. 혐오 카테고리 매핑 테이블 정의
 * 3. 신뢰도 점수 계산 알고리즘
 * 4. 텍스트 범위 정보 변환 로직
 * 5. API 응답 상태 검증 및 에러 처리
 */
@Slf4j
@Component
public class TextAnalysisConverterImpl implements TextAnalysisConverter {

    @Override
    public AnalysisResult convertToAnalysisResult(TextAIResponse textAIResponse) throws ConversionException {
        // TODO: 개발자 B 구현
        // 1. API 응답 유효성 검증 (isSuccess, code 확인)
        // 2. blurredTextsInfo를 순회하며 TextAnalysisItem 생성
        // 3. FilteredIndex를 TextRange로 변환
        // 4. 혐오 카테고리 표준화 및 신뢰도 계산
        // 5. 처리 통계 집계

        log.info("텍스트 AI 응답 변환 시작 - 성공 여부: {}, 코드: {}",
            textAIResponse != null ? textAIResponse.isSuccess() : "null",
            textAIResponse != null ? textAIResponse.getCode() : "null");

        if (!isValidResponse(textAIResponse)) {
            throw new ConversionException("유효하지 않은 텍스트 AI 응답: " +
                (textAIResponse != null ? textAIResponse.getMessage() : "null response"));
        }

        // 임시 구현 - 개발자 B가 실제 변환 로직으로 대체
        return AnalysisResult.builder()
            .success(true)
            .analysisType("TEXT_ANALYSIS")
            .textResults(java.util.List.of()) // TODO: 실제 변환 결과
            .processingStats(AnalysisResult.ProcessingStats.builder()
                .totalRequested(0)
                .successfullyProcessed(0)
                .failed(0)
                .hatefulCount(0)
                .build())
            .additionalData(java.util.Map.of())
            .build();
    }

    @Override
    public TextLabels convertToTextLabel(String aiLabel) {
        // TODO: 개발자 B 구현
        // AI 컨테이너 라벨을 TextLabels enum으로 매핑
        // "IN" -> TextLabels.INSULT
        // "VI" -> TextLabels.VIOLENCE
        // "PO" -> TextLabels.POLITICS
        // "AD" -> TextLabels.AD
        // "SE" -> TextLabels.SEXUAL

        if (aiLabel == null || "CLEAN".equalsIgnoreCase(aiLabel)) {
            return null;
        }

        // 임시 구현 - 개발자 B가 실제 매핑 로직으로 대체
        return switch (aiLabel.toUpperCase()) {
            case "IN" -> TextLabels.INSULT;
            case "VI" -> TextLabels.VIOLENCE;
            case "PO" -> TextLabels.POLITICS;
            case "AD" -> TextLabels.AD;
            case "SE" -> TextLabels.SEXUAL;
            default -> null; // 알 수 없는 라벨은 null 반환
        };
    }

    @Override
    public double calculateConfidenceScore(TextAIResponse.FilteredIndex filteredIndex) {
        // TODO: 개발자 B 구현
        // confidence Map에서 감지된 카테고리들의 신뢰도 계산
        // 최대값, 평균값, 또는 가중평균 중 선택

        if (filteredIndex == null || filteredIndex.getConfidence() == null) {
            return 0.0;
        }

        // 임시 구현 - 감지된 라벨 중 최대 신뢰도 반환
        return filteredIndex.getDetectedLabels().stream()
            .mapToDouble(label -> filteredIndex.getConfidence().getOrDefault(label, 0.0))
            .max()
            .orElse(0.0);
    }
}