package backend.SSAFY_PTJ2.infrastructure.fastapi.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

/**
 * FastAPI 텍스트 분석 서비스의 원시 응답 결과 DTO
 *
 * FastAPI에서 AI 모델을 통해 분석한 순수한 결과
 * 사용자 개인설정 적용 전의 원시 데이터
 *
 * TODO: FastAPI 팀과 협의하여 정확한 응답 스키마 확정 필요
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TextAnalysisRawResult {

    /**
     * 작업 고유 ID (요청 시 전달된 jobId와 동일해야 함)
     */
    private String jobId;

    /**
     * 분석된 원본 텍스트
     */
    private String originalText;

    /**
     * 독성/혐오 표현 점수 (0.0 ~ 1.0)
     * 0.0: 전혀 독성이 없음
     * 1.0: 매우 강한 독성/혐오 표현
     */
    private double toxicityScore;

    /**
     * 욕설 점수 (0.0 ~ 1.0)
     * 0.0: 욕설 없음
     * 1.0: 강한 욕설 포함
     */
    private double profanityScore;

    /**
     * 감정 점수 (0.0 ~ 1.0)
     * 0.0: 매우 부정적
     * 0.5: 중립적
     * 1.0: 매우 긍정적
     *
     * TODO: 향후 감정 분석 기능 추가 시 사용
     */
    private double sentimentScore;

    /**
     * 스팸 점수 (0.0 ~ 1.0)
     * 0.0: 정상적인 텍스트
     * 1.0: 스팸성 텍스트
     *
     * TODO: 향후 스팸 탐지 기능 추가 시 사용
     */
    private double spamScore;

    /**
     * 감지된 문제 단어들
     * 욕설, 혐오 표현 등으로 탐지된 구체적인 단어들
     */
    private List<String> detectedWords;

    /**
     * 카테고리별 상세 점수
     *
     * 예시:
     * {
     *   "hate_speech": 0.3,
     *   "personal_attack": 0.1,
     *   "discrimination": 0.0,
     *   "sexual_content": 0.0
     * }
     */
    private Map<String, Double> categoryScores;

    /**
     * 언어 감지 결과
     * "ko", "en", "mixed" 등
     */
    private String detectedLanguage;

    /**
     * AI 모델 신뢰도 (0.0 ~ 1.0)
     * 분석 결과에 대한 모델의 자신감 수준
     */
    private double modelConfidence;

    /**
     * 처리 시간 (밀리초)
     * FastAPI에서 이 요청을 처리하는데 걸린 시간
     */
    private long processingTimeMs;

    /**
     * 추가 메타데이터
     * 향후 확장을 위한 유연한 필드
     *
     * 예시:
     * {
     *   "model_version": "v2.1.0",
     *   "text_length": 150,
     *   "word_count": 25
     * }
     */
    private Map<String, Object> metadata;

    // ========================================
    // 편의 메서드들
    // ========================================

    /**
     * 높은 독성 점수 여부 확인 (임계값 0.7)
     */
    public boolean isHighToxicity() {
        return toxicityScore > 0.7;
    }

    /**
     * 욕설 포함 여부 확인 (임계값 0.3)
     */
    public boolean containsProfanity() {
        return profanityScore > 0.3;
    }

    /**
     * 전반적으로 문제가 있는 텍스트인지 확인
     */
    public boolean isProblematic() {
        return isHighToxicity() || containsProfanity() || spamScore > 0.5;
    }

    /**
     * 분석 품질이 신뢰할만한지 확인
     */
    public boolean isReliableAnalysis() {
        return modelConfidence > 0.6 &&
               detectedLanguage != null &&
               !detectedLanguage.equals("unknown");
    }
}