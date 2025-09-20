package backend.SSAFY_PTJ2.infrastructure.user.dto;

import lombok.Builder;
import lombok.Data;

import java.util.Arrays;
import java.util.List;

/**
 * 사용자 텍스트 필터링 개인설정 DTO
 *
 * 사용자별로 다른 텍스트 필터링 기준을 정의
 * Redis Hash에 저장되어 실시간으로 조회됨
 */
@Data
@Builder
public class UserTextPreference {

    /**
     * 민감도 레벨 (0.1 ~ 0.9)
     * - 0.1: 매우 둔감 (확실한 혐오 표현만 차단)
     * - 0.5: 보통 (일반적인 기준)
     * - 0.9: 매우 민감 (의심스러운 표현도 차단)
     */
    private double sensitivityLevel;

    /**
     * 욕설 차단 여부
     * true: 욕설을 마스킹 처리 (*** 으로 치환)
     * false: 욕설 검출하지만 마스킹하지 않음
     */
    private boolean blockProfanity;

    /**
     * 사용자 정의 차단 단어 목록
     * 사용자가 직접 설정한 추가 차단 단어들
     * 이 단어들이 포함된 텍스트는 무조건 차단
     */
    private List<String> customBlockWords;

    /**
     * 텍스트 길이별 차등 적용 여부
     * true: 짧은 텍스트(50자 이하)는 더 엄격하게 필터링
     * false: 텍스트 길이와 무관하게 동일한 기준 적용
     */
    private boolean enableLengthBasedFiltering;

    /**
     * 문맥 분석 사용 여부 (향후 확장용)
     * true: 단어 단위가 아닌 문맥 전체를 고려한 분석
     * false: 단순 키워드 기반 분석
     */
    private boolean enableContextualAnalysis;

    /**
     * 기본 설정값 반환 (사용자 설정이 없을 때 사용)
     *
     * @return 기본 텍스트 필터링 설정
     */
    public static UserTextPreference getDefault() {
        return UserTextPreference.builder()
                .sensitivityLevel(0.5)  // 보통 수준
                .blockProfanity(true)   // 욕설 차단 활성화
                .customBlockWords(Arrays.asList()) // 빈 커스텀 단어 목록
                .enableLengthBasedFiltering(false)  // 길이별 차등 비활성화
                .enableContextualAnalysis(false)   // 문맥 분석 비활성화
                .build();
    }

    /**
     * 엄격한 설정값 (미성년자용 등)
     *
     * @return 엄격한 텍스트 필터링 설정
     */
    public static UserTextPreference getStrictMode() {
        return UserTextPreference.builder()
                .sensitivityLevel(0.8)  // 높은 민감도
                .blockProfanity(true)   // 욕설 차단 활성화
                .customBlockWords(Arrays.asList("싫어", "바보", "멍청이")) // 기본 차단 단어
                .enableLengthBasedFiltering(true)   // 길이별 차등 활성화
                .enableContextualAnalysis(true)    // 문맥 분석 활성화
                .build();
    }

    /**
     * 관대한 설정값 (성인용, 자유로운 환경)
     *
     * @return 관대한 텍스트 필터링 설정
     */
    public static UserTextPreference getPermissiveMode() {
        return UserTextPreference.builder()
                .sensitivityLevel(0.2)  // 낮은 민감도
                .blockProfanity(false)  // 욕설 차단 비활성화
                .customBlockWords(Arrays.asList()) // 빈 커스텀 단어 목록
                .enableLengthBasedFiltering(false)  // 길이별 차등 비활성화
                .enableContextualAnalysis(false)   // 문맥 분석 비활성화
                .build();
    }

    /**
     * 설정 유효성 검증
     *
     * @return 설정이 유효하면 true
     */
    public boolean isValid() {
        // 민감도 레벨 범위 체크
        if (sensitivityLevel < 0.0 || sensitivityLevel > 1.0) {
            return false;
        }

        // 커스텀 단어 목록 체크
        if (customBlockWords != null) {
            for (String word : customBlockWords) {
                if (word == null || word.trim().isEmpty()) {
                    return false;
                }
            }
        }

        return true;
    }
}