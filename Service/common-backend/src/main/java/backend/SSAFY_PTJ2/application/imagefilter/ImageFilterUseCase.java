package backend.SSAFY_PTJ2.application.imagefilter;

import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterResponseDto;
import backend.SSAFY_PTJ2.infrastructure.fastapi.dto.ImageAnalysisRawResult;
import backend.SSAFY_PTJ2.infrastructure.redis.RedisQueueService;
import backend.SSAFY_PTJ2.infrastructure.user.UserPreferenceService;
import backend.SSAFY_PTJ2.infrastructure.user.dto.UserImagePreference;
import backend.SSAFY_PTJ2.infrastructure.socket.SocketResultSender;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * 이미지 필터링 비즈니스 로직 UseCase
 *
 * 책임:
 * 1. FastAPI 원시 이미지 분석 결과 수신
 * 2. 사용자별 이미지 필터링 개인설정 조회 및 적용
 * 3. 비즈니스 룰 기반 최종 판단 (허용/차단/수정)
 * 4. Socket.IO를 통한 결과 전송
 * 5. 에러 처리 및 복구
 *
 * 비즈니스 룰:
 * - 사용자 필터 레벨(LOW/MEDIUM/HIGH)에 따른 임계값 조정
 * - 성인 콘텐츠/폭력성 차단 설정 적용
 * - 이미지 크기/해상도별 차등 적용
 * - 영역별 상세 분석 결과 제공 (향후 확장)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ImageFilterUseCase {

    @Autowired
    private final UserPreferenceService userPreferenceService;

    @Autowired
    private final RedisQueueService redisQueueService;

    @Autowired
    private final SocketResultSender socketResultSender;

    // ========================================
    // 배치 결과 처리 (메인 로직)
    // ========================================

    /**
     * FastAPI에서 받은 이미지 분석 원시 결과를 처리
     *
     * @param rawResults FastAPI에서 받은 원시 분석 결과 리스트
     */
    public void processAnalysisResults(List<ImageAnalysisRawResult> rawResults) {
        log.info("이미지 분석 결과 처리 시작: {} 개 결과", rawResults.size());

        for (ImageAnalysisRawResult rawResult : rawResults) {
            processSingleResult(rawResult);
        }

        log.info("이미지 분석 결과 처리 완료");
    }

    /**
     * 개별 이미지 분석 결과 처리
     *
     * @param rawResult FastAPI 원시 분석 결과
     */
    private void processSingleResult(ImageAnalysisRawResult rawResult) {
        String jobId = rawResult.getJobId();

        try {
            // 1. Redis에서 클라이언트 세션 ID 조회
            String clientSessionId = redisQueueService.getClientByJobId(jobId);
            if (clientSessionId == null) {
                log.warn("이미지 분석 결과 처리 실패 - 작업 매핑을 찾을 수 없음: jobId={}", jobId);
                return;
            }

            log.debug("이미지 분석 결과 처리 시작: jobId={}, client={}, fileName={}",
                jobId, clientSessionId, rawResult.getFileName());

            // 2. 사용자 이미지 필터링 개인설정 조회
            UserImagePreference userPreference = userPreferenceService.getImagePreference(clientSessionId);
            log.debug("사용자 이미지 설정 조회 완료: client={}, filterLevel={}, blockAdult={}, blockViolence={}",
                clientSessionId, userPreference.getFilterLevel(),
                userPreference.isBlockAdultContent(), userPreference.isBlockViolence());

            // 3. 비즈니스 룰 적용하여 최종 결과 생성
            ImageFilterResponseDto finalResult = applyImageBusinessRules(rawResult, userPreference);

            // 4. Socket.IO를 통해 클라이언트에게 결과 전송
            socketResultSender.sendImageResult(clientSessionId, finalResult);

            // 5. Redis에서 작업 매핑 정리
            redisQueueService.removeJobMapping(jobId);

            log.info("이미지 분석 결과 전송 완료: jobId={}, result={}, violationCount={}",
                jobId, finalResult.getResult(),
                finalResult.getViolations() != null ? finalResult.getViolations().size() : 0);

        } catch (Exception e) {
            log.error("이미지 분석 결과 처리 중 오류 발생: jobId={}", jobId, e);

            // 에러 발생 시에도 클라이언트에게 에러 응답 전송
            sendErrorResponse(jobId, "이미지 분석 결과 처리 중 오류가 발생했습니다: " + e.getMessage());
        }
    }

    // ========================================
    // 핵심 비즈니스 룰 적용
    // ========================================

    /**
     * FastAPI 원시 결과와 사용자 개인설정을 조합하여 최종 이미지 필터링 결과 생성
     *
     * @param rawResult FastAPI 원시 분석 결과
     * @param userPreference 사용자 이미지 필터링 개인설정
     * @return 최종 이미지 필터링 결과
     */
    private ImageFilterResponseDto applyImageBusinessRules(
            ImageAnalysisRawResult rawResult,
            UserImagePreference userPreference) {

        log.debug("이미지 비즈니스 룰 적용 시작: jobId={}, adult={}, violence={}, inappropriate={}",
            rawResult.getJobId(), rawResult.getAdultContentScore(),
            rawResult.getViolenceScore(), rawResult.getInappropriateScore());

        // FastAPI에서 받은 원시 데이터 추출
        double adultContentScore = rawResult.getAdultContentScore();       // 성인 콘텐츠 점수 (0.0 ~ 1.0)
        double violenceScore = rawResult.getViolenceScore();               // 폭력성 점수 (0.0 ~ 1.0)
        double inappropriateScore = rawResult.getInappropriateScore();     // 부적절한 콘텐츠 점수 (0.0 ~ 1.0)
        List<ImageAnalysisRawResult.DetectedRegion> detectedRegions = rawResult.getDetectedRegions(); // 감지된 영역들

        // 사용자 개인설정 추출
        UserImagePreference.FilterLevel userFilterLevel = userPreference.getFilterLevel();  // LOW, MEDIUM, HIGH
        boolean blockAdultContent = userPreference.isBlockAdultContent();
        boolean blockViolence = userPreference.isBlockViolence();

        // ========================================
        // 비즈니스 룰 1: 필터 레벨에 따른 임계값 설정
        // ========================================
        double threshold = calculateThresholdByFilterLevel(userFilterLevel);
        log.debug("임계값 설정: filterLevel={}, threshold={}", userFilterLevel, threshold);

        // 최종 판단 결과 변수들
        List<ImageFilterResponseDto.DetectedViolation> violations = new ArrayList<>();
        ImageFilterResponseDto.FilterResult result = ImageFilterResponseDto.FilterResult.ALLOWED;

        // ========================================
        // 비즈니스 룰 2: 성인 콘텐츠 검사
        // ========================================
        if (blockAdultContent && adultContentScore > threshold) {
            result = ImageFilterResponseDto.FilterResult.BLOCKED;

            violations.add(ImageFilterResponseDto.DetectedViolation.builder()
                .type(ImageFilterResponseDto.ViolationType.ADULT_CONTENT)
                .description(String.format("성인 콘텐츠 감지 (점수: %.2f, 기준: %.2f)", adultContentScore, threshold))
                .confidence(adultContentScore)
                .location(findPrimaryViolationLocation(detectedRegions, "adult"))
                .build());

            log.debug("성인 콘텐츠 감지: jobId={}, score={}, threshold={}", rawResult.getJobId(), adultContentScore, threshold);
        }

        // ========================================
        // 비즈니스 룰 3: 폭력성 검사
        // ========================================
        if (blockViolence && violenceScore > threshold) {
            result = ImageFilterResponseDto.FilterResult.BLOCKED;

            violations.add(ImageFilterResponseDto.DetectedViolation.builder()
                .type(ImageFilterResponseDto.ViolationType.VIOLENCE)
                .description(String.format("폭력적 콘텐츠 감지 (점수: %.2f, 기준: %.2f)", violenceScore, threshold))
                .confidence(violenceScore)
                .location(findPrimaryViolationLocation(detectedRegions, "violence"))
                .build());

            log.debug("폭력적 콘텐츠 감지: jobId={}, score={}, threshold={}", rawResult.getJobId(), violenceScore, threshold);
        }

        // ========================================
        // 비즈니스 룰 4: 일반적 부적절 콘텐츠 검사 (사용자 설정과 무관하게 적용)
        // ========================================
        if (inappropriateScore > threshold) {
            result = ImageFilterResponseDto.FilterResult.BLOCKED;

            violations.add(ImageFilterResponseDto.DetectedViolation.builder()
                .type(ImageFilterResponseDto.ViolationType.INAPPROPRIATE_CONTENT)
                .description(String.format("부적절한 콘텐츠 감지 (점수: %.2f, 기준: %.2f)", inappropriateScore, threshold))
                .confidence(inappropriateScore)
                .location(findPrimaryViolationLocation(detectedRegions, "inappropriate"))
                .build());

            log.debug("부적절한 콘텐츠 감지: jobId={}, score={}, threshold={}", rawResult.getJobId(), inappropriateScore, threshold);
        }

        // ========================================
        // 비즈니스 룰 5: 이미지 품질 기반 추가 판단 (향후 확장)
        // ========================================
        // TODO: 이미지 해상도가 너무 낮으면 분석 신뢰도 감소
        // TODO: 이미지 크기가 너무 작으면 오탐 가능성 증가
        // TODO: 블러 처리된 이미지는 다른 임계값 적용

        // ========================================
        // 비즈니스 룰 6: 다중 위반 시 심각도 조정
        // ========================================
        if (violations.size() > 1) {
            // 여러 위반 사항이 동시에 감지되면 더 엄격하게 판단
            result = ImageFilterResponseDto.FilterResult.BLOCKED;
            log.debug("다중 위반 감지로 차단 확정: jobId={}, violationCount={}", rawResult.getJobId(), violations.size());
        }

        // 최종 신뢰도 점수 계산 (가장 높은 점수 사용)
        double finalConfidenceScore = Math.max(adultContentScore, Math.max(violenceScore, inappropriateScore));

        // 최종 결과 DTO 생성
        ImageFilterResponseDto finalResult = ImageFilterResponseDto.builder()
                .originalFileName(rawResult.getFileName())
                .result(result)
                .filteredImageData(result == ImageFilterResponseDto.FilterResult.BLOCKED ? null : rawResult.getOriginalImageData())
                .violations(violations)
                .confidenceScore(finalConfidenceScore)
                .status(backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto.ProcessStatus.COMPLETED)
                .timestamp(LocalDateTime.now())
                .analysisDetails(createImageAnalysisMetadata(rawResult, userPreference, result))
                .build();

        log.info("이미지 비즈니스 룰 적용 완료: jobId={}, result={}, violationCount={}",
            rawResult.getJobId(), result, violations.size());

        return finalResult;
    }

    // ========================================
    // 유틸리티 메서드들
    // ========================================

    /**
     * 사용자 필터 레벨에 따른 임계값 계산
     *
     * @param filterLevel 사용자 필터 레벨
     * @return 해당 레벨의 임계값
     */
    private double calculateThresholdByFilterLevel(UserImagePreference.FilterLevel filterLevel) {
        return switch (filterLevel) {
            case LOW -> 0.8;      // 매우 확실한 것만 차단 (관대한 설정)
            case MEDIUM -> 0.5;   // 보통 수준의 의심스러운 것도 차단
            case HIGH -> 0.2;     // 약간이라도 의심스러우면 차단 (엄격한 설정)
        };
    }

    /**
     * 특정 위반 유형의 주요 위치 찾기
     * FastAPI에서 제공하는 bounding box 정보 중 가장 신뢰도 높은 영역 반환
     *
     * @param detectedRegions FastAPI에서 제공한 감지 영역들
     * @param violationType 위반 유형 ("adult", "violence", "inappropriate")
     * @return 주요 위반 위치의 bounding box
     */
    private ImageFilterResponseDto.BoundingBox findPrimaryViolationLocation(
            List<ImageAnalysisRawResult.DetectedRegion> detectedRegions,
            String violationType) {

        if (detectedRegions == null || detectedRegions.isEmpty()) {
            // 영역 정보가 없으면 전체 이미지 영역 반환
            return ImageFilterResponseDto.BoundingBox.builder()
                .x(0).y(0).width(100).height(100)
                .build();
        }

        // 해당 위반 유형의 영역 중 신뢰도가 가장 높은 것 찾기
        ImageAnalysisRawResult.DetectedRegion primaryRegion = detectedRegions.stream()
            .filter(region -> violationType.equalsIgnoreCase(region.getType()))
            .max((r1, r2) -> Double.compare(r1.getConfidence(), r2.getConfidence()))
            .orElse(detectedRegions.get(0)); // 없으면 첫 번째 영역

        return ImageFilterResponseDto.BoundingBox.builder()
            .x(primaryRegion.getX())
            .y(primaryRegion.getY())
            .width(primaryRegion.getWidth())
            .height(primaryRegion.getHeight())
            .build();
    }

    /**
     * 이미지 분석 메타데이터 생성 (디버깅 및 로깅용)
     */
    private java.util.Map<String, Object> createImageAnalysisMetadata(
            ImageAnalysisRawResult rawResult,
            UserImagePreference userPreference,
            ImageFilterResponseDto.FilterResult result) {

        return java.util.Map.of(
            "originalScores", java.util.Map.of(
                "adultContent", rawResult.getAdultContentScore(),
                "violence", rawResult.getViolenceScore(),
                "inappropriate", rawResult.getInappropriateScore()
            ),
            "userSettings", java.util.Map.of(
                "filterLevel", userPreference.getFilterLevel().toString(),
                "blockAdultContent", userPreference.isBlockAdultContent(),
                "blockViolence", userPreference.isBlockViolence()
            ),
            "processingResult", java.util.Map.of(
                "result", result.toString(),
                "threshold", calculateThresholdByFilterLevel(userPreference.getFilterLevel()),
                "processedAt", LocalDateTime.now().toString(),
                "version", "1.0"
            ),
            "imageInfo", java.util.Map.of(
                "fileName", rawResult.getFileName() != null ? rawResult.getFileName() : "unknown",
                "detectedRegions", rawResult.getDetectedRegions() != null ? rawResult.getDetectedRegions().size() : 0
            )
        );
    }

    // ========================================
    // 에러 처리
    // ========================================

    /**
     * 배치 처리 중 오류 발생 시 호출되는 에러 처리 메서드
     *
     * @param failedBatch 실패한 배치 작업들
     * @param errorMessage 에러 메시지
     */
    public void handleBatchError(List<RedisQueueService.ImageBatchItem> failedBatch, String errorMessage) {
        log.error("이미지 배치 처리 에러 처리 시작: {} 개 작업, error={}", failedBatch.size(), errorMessage);

        for (RedisQueueService.ImageBatchItem item : failedBatch) {
            try {
                sendErrorResponse(item.getJobId(), errorMessage);
            } catch (Exception e) {
                log.error("이미지 에러 응답 전송 실패: jobId={}", item.getJobId(), e);
            }
        }
    }

    /**
     * 개별 작업에 대한 에러 응답 전송
     *
     * @param jobId 작업 ID
     * @param errorMessage 에러 메시지
     */
    private void sendErrorResponse(String jobId, String errorMessage) {
        String clientSessionId = redisQueueService.getClientByJobId(jobId);

        if (clientSessionId != null) {
            ImageFilterResponseDto errorResponse = ImageFilterResponseDto.builder()
                .originalFileName("unknown")
                .result(ImageFilterResponseDto.FilterResult.BLOCKED)
                .filteredImageData(null)
                .violations(new ArrayList<>())
                .confidenceScore(0.0)
                .status(backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto.ProcessStatus.FAILED)
                .errorMessage(errorMessage)
                .timestamp(LocalDateTime.now())
                .build();

            socketResultSender.sendImageResult(clientSessionId, errorResponse);
            redisQueueService.removeJobMapping(jobId);

            log.info("이미지 에러 응답 전송 완료: jobId={}, client={}", jobId, clientSessionId);
        }
    }
}