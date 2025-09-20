package backend.SSAFY_PTJ2.infrastructure.user.dto;

import lombok.Builder;
import lombok.Data;

/**
 * 사용자 이미지 필터링 개인설정 DTO
 *
 * 사용자별로 다른 이미지 필터링 기준을 정의
 * Redis Hash에 저장되어 실시간으로 조회됨
 */
@Data
@Builder
public class UserImagePreference {

    /**
     * 필터링 강도 레벨
     */
    public enum FilterLevel {
        LOW,    // 관대한 필터링 (임계값: 0.8) - 확실한 것만 차단
        MEDIUM, // 보통 필터링 (임계값: 0.5) - 일반적인 기준
        HIGH    // 엄격한 필터링 (임계값: 0.2) - 의심스러운 것도 차단
    }

    /**
     * 전체적인 필터링 강도
     * 모든 위반 유형에 대한 기본 임계값을 결정
     */
    private FilterLevel filterLevel;

    /**
     * 성인 콘텐츠 차단 여부
     * true: 성인 콘텐츠 감지 시 차단
     * false: 성인 콘텐츠 감지해도 허용
     */
    private boolean blockAdultContent;

    /**
     * 폭력적 콘텐츠 차단 여부
     * true: 폭력적 이미지 감지 시 차단
     * false: 폭력적 이미지 감지해도 허용
     */
    private boolean blockViolence;

    /**
     * 스팸성 이미지 차단 여부 (향후 확장용)
     * true: 광고, 스팸성 이미지 차단
     * false: 스팸성 이미지 허용
     */
    private boolean blockSpam;

    /**
     * 이미지 해상도별 차등 적용 여부
     * true: 고해상도 이미지는 더 정확한 분석 적용
     * false: 해상도와 무관하게 동일한 기준 적용
     */
    private boolean enableResolutionBasedFiltering;

    /**
     * 영역별 상세 분석 사용 여부 (향후 확장용)
     * true: 이미지 내 특정 영역별로 세밀한 분석
     * false: 이미지 전체에 대한 통합 분석만 수행
     */
    private boolean enableRegionBasedAnalysis;

    /**
     * 이미지 크기 임계값 (KB 단위)
     * 이 크기 이하의 이미지는 더 관대하게 처리
     * (작은 이미지는 오탐 가능성이 높기 때문)
     */
    private int smallImageThresholdKB;

    /**
     * 기본 설정값 반환 (사용자 설정이 없을 때 사용)
     *
     * @return 기본 이미지 필터링 설정
     */
    public static UserImagePreference getDefault() {
        return UserImagePreference.builder()
                .filterLevel(FilterLevel.MEDIUM)        // 보통 수준 필터링
                .blockAdultContent(true)                // 성인 콘텐츠 차단
                .blockViolence(true)                    // 폭력 콘텐츠 차단
                .blockSpam(false)                       // 스팸 차단 비활성화
                .enableResolutionBasedFiltering(false) // 해상도별 차등 비활성화
                .enableRegionBasedAnalysis(false)      // 영역별 분석 비활성화
                .smallImageThresholdKB(50)              // 50KB 이하는 작은 이미지로 간주
                .build();
    }

    /**
     * 엄격한 설정값 (미성년자용, 학교/직장 환경 등)
     *
     * @return 엄격한 이미지 필터링 설정
     */
    public static UserImagePreference getStrictMode() {
        return UserImagePreference.builder()
                .filterLevel(FilterLevel.HIGH)          // 높은 수준 필터링
                .blockAdultContent(true)                // 성인 콘텐츠 차단
                .blockViolence(true)                    // 폭력 콘텐츠 차단
                .blockSpam(true)                        // 스팸 차단 활성화
                .enableResolutionBasedFiltering(true)  // 해상도별 차등 활성화
                .enableRegionBasedAnalysis(true)       // 영역별 분석 활성화
                .smallImageThresholdKB(100)             // 더 큰 크기까지 작은 이미지로 간주
                .build();
    }

    /**
     * 관대한 설정값 (성인용, 예술/창작 환경 등)
     *
     * @return 관대한 이미지 필터링 설정
     */
    public static UserImagePreference getPermissiveMode() {
        return UserImagePreference.builder()
                .filterLevel(FilterLevel.LOW)           // 낮은 수준 필터링
                .blockAdultContent(false)               // 성인 콘텐츠 허용
                .blockViolence(false)                   // 폭력 콘텐츠 허용
                .blockSpam(false)                       // 스팸 허용
                .enableResolutionBasedFiltering(false) // 해상도별 차등 비활성화
                .enableRegionBasedAnalysis(false)      // 영역별 분석 비활성화
                .smallImageThresholdKB(10)              // 10KB 이하만 작은 이미지로 간주
                .build();
    }

    /**
     * 필터 레벨에 따른 임계값 반환
     *
     * @return 해당 레벨의 임계값 (0.0 ~ 1.0)
     */
    public double getThreshold() {
        return switch (filterLevel) {
            case LOW -> 0.8;
            case MEDIUM -> 0.5;
            case HIGH -> 0.2;
        };
    }

    /**
     * 설정 유효성 검증
     *
     * @return 설정이 유효하면 true
     */
    public boolean isValid() {
        // 필터 레벨 null 체크
        if (filterLevel == null) {
            return false;
        }

        // 이미지 크기 임계값 체크 (1KB ~ 10MB)
        if (smallImageThresholdKB < 1 || smallImageThresholdKB > 10240) {
            return false;
        }

        return true;
    }

    /**
     * 현재 설정이 엄격한 모드인지 확인
     *
     * @return 엄격한 모드이면 true
     */
    public boolean isStrictMode() {
        return filterLevel == FilterLevel.HIGH &&
               blockAdultContent &&
               blockViolence &&
               blockSpam;
    }

    /**
     * 현재 설정이 관대한 모드인지 확인
     *
     * @return 관대한 모드이면 true
     */
    public boolean isPermissiveMode() {
        return filterLevel == FilterLevel.LOW &&
               !blockAdultContent &&
               !blockViolence &&
               !blockSpam;
    }
}