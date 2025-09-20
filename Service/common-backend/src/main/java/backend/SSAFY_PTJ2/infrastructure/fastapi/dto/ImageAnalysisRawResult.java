package backend.SSAFY_PTJ2.infrastructure.fastapi.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

/**
 * FastAPI 이미지 분석 서비스의 원시 응답 결과 DTO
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
public class ImageAnalysisRawResult {

    /**
     * 작업 고유 ID (요청 시 전달된 jobId와 동일해야 함)
     */
    private String jobId;

    /**
     * 분석된 이미지 파일명
     */
    private String fileName;

    /**
     * 원본 이미지 데이터 (필요시 클라이언트에게 다시 전송)
     * Base64 인코딩된 문자열
     */
    private String originalImageData;

    /**
     * 성인 콘텐츠 점수 (0.0 ~ 1.0)
     * 0.0: 전혀 성인 콘텐츠 아님
     * 1.0: 명백한 성인 콘텐츠
     */
    private double adultContentScore;

    /**
     * 폭력성 점수 (0.0 ~ 1.0)
     * 0.0: 전혀 폭력적이지 않음
     * 1.0: 매우 폭력적인 이미지
     */
    private double violenceScore;

    /**
     * 일반적 부적절성 점수 (0.0 ~ 1.0)
     * 혐오, 차별, 기타 부적절한 내용
     */
    private double inappropriateScore;

    /**
     * 스팸성 이미지 점수 (0.0 ~ 1.0)
     * 광고, 도배성 이미지 등
     *
     * TODO: 향후 스팸 탐지 기능 추가 시 사용
     */
    private double spamScore;

    /**
     * 이미지 품질 점수 (0.0 ~ 1.0)
     * 0.0: 매우 낮은 품질 (블러, 노이즈 등)
     * 1.0: 매우 높은 품질
     */
    private double qualityScore;

    /**
     * 감지된 특정 영역들
     * 문제가 되는 부분의 위치 정보
     */
    private List<DetectedRegion> detectedRegions;

    /**
     * 이미지 메타정보
     */
    private ImageMetadata imageMetadata;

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
     */
    private Map<String, Object> metadata;

    // ========================================
    // 내부 클래스들
    // ========================================

    /**
     * 감지된 영역 정보
     * 이미지 내에서 문제가 되는 특정 영역의 위치와 정보
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DetectedRegion {

        /**
         * 영역 타입
         * "adult", "violence", "inappropriate", "face", "text" 등
         */
        private String type;

        /**
         * 이 영역에 대한 신뢰도 (0.0 ~ 1.0)
         */
        private double confidence;

        /**
         * Bounding Box - X 좌표 (픽셀)
         */
        private int x;

        /**
         * Bounding Box - Y 좌표 (픽셀)
         */
        private int y;

        /**
         * Bounding Box - 너비 (픽셀)
         */
        private int width;

        /**
         * Bounding Box - 높이 (픽셀)
         */
        private int height;

        /**
         * 영역별 상세 점수
         * 해당 영역의 세부 분석 결과
         */
        private Map<String, Double> scores;

        /**
         * 영역 설명
         * "인물 얼굴", "텍스트 영역", "문제 영역" 등
         */
        private String description;
    }

    /**
     * 이미지 메타정보
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ImageMetadata {

        /**
         * 이미지 너비 (픽셀)
         */
        private int width;

        /**
         * 이미지 높이 (픽셀)
         */
        private int height;

        /**
         * 이미지 포맷 ("PNG", "JPEG", "GIF" 등)
         */
        private String format;

        /**
         * 파일 크기 (바이트)
         */
        private long fileSizeBytes;

        /**
         * 색상 채널 수 (1: 그레이스케일, 3: RGB, 4: RGBA)
         */
        private int channels;

        /**
         * 비트 깊이 (8, 16, 32 등)
         */
        private int bitDepth;

        /**
         * 압축 여부
         */
        private boolean compressed;

        /**
         * EXIF 데이터 포함 여부
         */
        private boolean hasExifData;
    }

    // ========================================
    // 편의 메서드들
    // ========================================

    /**
     * 높은 성인 콘텐츠 점수 여부 확인 (임계값 0.7)
     */
    public boolean isHighAdultContent() {
        return adultContentScore > 0.7;
    }

    /**
     * 높은 폭력성 점수 여부 확인 (임계값 0.7)
     */
    public boolean isHighViolence() {
        return violenceScore > 0.7;
    }

    /**
     * 부적절한 이미지 여부 확인 (임계값 0.5)
     */
    public boolean isInappropriate() {
        return inappropriateScore > 0.5;
    }

    /**
     * 전반적으로 문제가 있는 이미지인지 확인
     */
    public boolean isProblematic() {
        return isHighAdultContent() || isHighViolence() || isInappropriate() || spamScore > 0.5;
    }

    /**
     * 이미지 품질이 분석하기에 충분한지 확인
     */
    public boolean hasGoodQuality() {
        return qualityScore > 0.5 &&
               imageMetadata != null &&
               imageMetadata.getWidth() > 100 &&
               imageMetadata.getHeight() > 100;
    }

    /**
     * 분석 품질이 신뢰할만한지 확인
     */
    public boolean isReliableAnalysis() {
        return modelConfidence > 0.6 && hasGoodQuality();
    }

    /**
     * 큰 이미지인지 확인 (1MB 이상)
     */
    public boolean isLargeImage() {
        return imageMetadata != null && imageMetadata.getFileSizeBytes() > 1024 * 1024;
    }

    /**
     * 고해상도 이미지인지 확인 (Full HD 이상)
     */
    public boolean isHighResolution() {
        return imageMetadata != null &&
               imageMetadata.getWidth() >= 1920 &&
               imageMetadata.getHeight() >= 1080;
    }
}