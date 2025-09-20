package backend.SSAFY_PTJ2.application.textfilter;

import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAnalysisResponseDto;
import backend.SSAFY_PTJ2.infrastructure.fastapi.dto.TextAnalysisRawResult;
import backend.SSAFY_PTJ2.infrastructure.redis.RedisQueueService;
import backend.SSAFY_PTJ2.infrastructure.user.UserPreferenceService;
import backend.SSAFY_PTJ2.infrastructure.user.dto.UserTextPreference;
import backend.SSAFY_PTJ2.infrastructure.socket.SocketResultSender;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * 텍스트 필터링 비즈니스 로직 UseCase
 *
 * 책임:
 * 1. FastAPI 원시 분석 결과 수신
 * 2. 사용자별 개인설정 조회 및 적용
 * 3. 비즈니스 룰 기반 최종 판단 (혐오 여부, 마스킹 등)
 * 4. Socket.IO를 통한 결과 전송
 * 5. 에러 처리 및 복구
 *
 * 비즈니스 룰:
 * - 사용자 민감도 레벨에 따른 임계값 조정
 * - 욕설 차단 설정에 따른 마스킹 처리
 * - 사용자 커스텀 차단 단어 적용
 * - 문맥 기반 추가 필터링 (추후 확장)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class TextFilterUseCase {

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
     * FastAPI에서 받은 텍스트 분석 원시 결과를 처리
     *
     * @param rawResults FastAPI에서 받은 원시 분석 결과 리스트
     */
    public void processAnalysisResults(List<TextAnalysisRawResult> rawResults) {
        log.info("텍스트 분석 결과 처리 시작: {} 개 결과", rawResults.size());

        for (TextAnalysisRawResult rawResult : rawResults) {
            processingleSingleResult(rawResult);
        }

        log.info("텍스트 분석 결과 처리 완료");
    }

    /**
     * 개별 텍스트 분석 결과 처리
     *
     * @param rawResult FastAPI 원시 분석 결과
     */
    private void processingleSingleResult(TextAnalysisRawResult rawResult) {
        String jobId = rawResult.getJobId();

        try {
            // 1. Redis에서 클라이언트 세션 ID 조회
            String clientSessionId = redisQueueService.getClientByJobId(jobId);
            if (clientSessionId == null) {
                log.warn("텍스트 분석 결과 처리 실패 - 작업 매핑을 찾을 수 없음: jobId={}", jobId);
                return;
            }

            log.debug("텍스트 분석 결과 처리 시작: jobId={}, client={}", jobId, clientSessionId);

            // 2. 사용자 텍스트 필터링 개인설정 조회
            UserTextPreference userPreference = userPreferenceService.getTextPreference(clientSessionId);
            log.debug("사용자 설정 조회 완료: client={}, sensitivity={}, blockProfanity={}",
                clientSessionId, userPreference.getSensitivityLevel(), userPreference.isBlockProfanity());

            // 3. 비즈니스 룰 적용하여 최종 결과 생성
            TextAnalysisResponseDto finalResult = applyTextBusinessRules(rawResult, userPreference);

            // 4. Socket.IO를 통해 클라이언트에게 결과 전송
            socketResultSender.sendTextResult(clientSessionId, finalResult);

            // 5. Redis에서 작업 매핑 정리
            redisQueueService.removeJobMapping(jobId);

            log.info("텍스트 분석 결과 전송 완료: jobId={}, blocked={}", jobId,
                finalResult.getDetectedIssues() != null && !finalResult.getDetectedIssues().isEmpty());

        } catch (Exception e) {
            log.error("텍스트 분석 결과 처리 중 오류 발생: jobId={}", jobId, e);

            // 에러 발생 시에도 클라이언트에게 에러 응답 전송
            sendErrorResponse(jobId, "텍스트 분석 결과 처리 중 오류가 발생했습니다: " + e.getMessage());
        }
    }

    // ========================================
    // 핵심 비즈니스 룰 적용
    // ========================================

    /**
     * FastAPI 원시 결과와 사용자 개인설정을 조합하여 최종 텍스트 분석 결과 생성
     *
     * @param rawResult FastAPI 원시 분석 결과
     * @param userPreference 사용자 텍스트 필터링 개인설정
     * @return 최종 텍스트 분석 결과
     */
    private TextAnalysisResponseDto applyTextBusinessRules(
            TextAnalysisRawResult rawResult,
            UserTextPreference userPreference) {

        log.debug("비즈니스 룰 적용 시작: jobId={}, toxicity={}, profanity={}",
            rawResult.getJobId(), rawResult.getToxicityScore(), rawResult.getProfanityScore());

        // FastAPI에서 받은 원시 데이터 추출
        double toxicityScore = rawResult.getToxicityScore();        // 독성/혐오 점수 (0.0 ~ 1.0)
        double profanityScore = rawResult.getProfanityScore();      // 욕설 점수 (0.0 ~ 1.0)
        List<String> detectedWords = rawResult.getDetectedWords(); // 감지된 문제 단어들
        String originalText = rawResult.getOriginalText();

        // 사용자 개인설정 추출
        double userSensitivity = userPreference.getSensitivityLevel();  // 0.1(둔감) ~ 0.9(민감)
        boolean blockProfanity = userPreference.isBlockProfanity();
        List<String> userCustomWords = userPreference.getCustomBlockWords();

        // 최종 판단 결과 변수들
        boolean shouldBlock = false;
        List<TextAnalysisResponseDto.DetectedIssue> issues = new ArrayList<>();
        String filteredText = originalText;

        // ========================================
        // 비즈니스 룰 1: 사용자 민감도에 따른 독성 콘텐츠 판단
        // ========================================
        if (toxicityScore > userSensitivity) {
            shouldBlock = true;
            issues.add(TextAnalysisResponseDto.DetectedIssue.builder()
                .type(TextAnalysisResponseDto.IssueType.HATE_SPEECH)
                .description(String.format("혐오 표현 감지 (점수: %.2f, 기준: %.2f)", toxicityScore, userSensitivity))
                .startPosition(0) // 전체 텍스트 대상이므로 0
                .endPosition(originalText.length())
                .severity(toxicityScore)
                .build());

            log.debug("독성 콘텐츠 감지: jobId={}, score={}, threshold={}", rawResult.getJobId(), toxicityScore, userSensitivity);
        }

        // ========================================
        // 비즈니스 룰 2: 욕설 차단 설정에 따른 욕설 마스킹
        // ========================================
        if (blockProfanity && profanityScore > 0.3) { // 욕설 임계값: 0.3
            shouldBlock = true;
            filteredText = maskProfanityWords(filteredText, detectedWords);

            issues.add(TextAnalysisResponseDto.DetectedIssue.builder()
                .type(TextAnalysisResponseDto.IssueType.PROFANITY)
                .description(String.format("욕설 감지 및 마스킹 처리 (점수: %.2f)", profanityScore))
                .startPosition(0)
                .endPosition(originalText.length())
                .severity(profanityScore)
                .build());

            log.debug("욕설 감지 및 마스킹: jobId={}, score={}, words={}", rawResult.getJobId(), profanityScore, detectedWords);
        }

        // ========================================
        // 비즈니스 룰 3: 사용자 커스텀 차단 단어 적용
        // ========================================
        for (String customWord : userCustomWords) {
            if (filteredText.toLowerCase().contains(customWord.toLowerCase())) {
                shouldBlock = true;
                filteredText = filteredText.replaceAll("(?i)" + java.util.regex.Pattern.quote(customWord), "***");

                issues.add(TextAnalysisResponseDto.DetectedIssue.builder()
                    .type(TextAnalysisResponseDto.IssueType.INAPPROPRIATE)
                    .description("사용자 정의 차단 단어 감지: " + customWord)
                    .startPosition(findWordPosition(originalText, customWord))
                    .endPosition(findWordPosition(originalText, customWord) + customWord.length())
                    .severity(1.0) // 사용자가 직접 설정한 단어이므로 최고 심각도
                    .build());

                log.debug("커스텀 차단 단어 감지: jobId={}, word={}", rawResult.getJobId(), customWord);
            }
        }

        // ========================================
        // 비즈니스 룰 4: 추가 문맥 기반 필터링 (향후 확장)
        // ========================================
        // TODO: 문장 구조, 은어, 줄임말 등을 고려한 고도화된 필터링
        // TODO: 긍정/부정 문맥 분석을 통한 오탐 감소
        // TODO: 특정 도메인(게임, SNS 등)별 특화 룰 적용

        // 최종 신뢰도 점수 계산 (가장 높은 점수 사용)
        double finalConfidenceScore = Math.max(toxicityScore, profanityScore);

        // 최종 결과 DTO 생성
        TextAnalysisResponseDto finalResult = TextAnalysisResponseDto.builder()
                .originalText(originalText)
                .filteredText(shouldBlock ? filteredText : originalText)
                .detectedIssues(issues)
                .confidenceScore(finalConfidenceScore)
                .status(backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto.ProcessStatus.COMPLETED)
                .timestamp(LocalDateTime.now())
                .analysisResults(createAnalysisMetadata(rawResult, userPreference, shouldBlock))
                .build();

        log.info("비즈니스 룰 적용 완료: jobId={}, blocked={}, issueCount={}",
            rawResult.getJobId(), shouldBlock, issues.size());

        return finalResult;
    }

    // ========================================
    // 유틸리티 메서드들
    // ========================================

    /**
     * 욕설 단어들을 마스킹 처리
     */
    private String maskProfanityWords(String text, List<String> profanityWords) {
        String result = text;
        for (String word : profanityWords) {
            // 대소문자 구분 없이 해당 단어를 별표로 치환
            result = result.replaceAll("(?i)" + java.util.regex.Pattern.quote(word), "*".repeat(word.length()));
        }
        return result;
    }

    /**
     * 텍스트에서 특정 단어의 시작 위치 찾기
     */
    private Integer findWordPosition(String text, String word) {
        int position = text.toLowerCase().indexOf(word.toLowerCase());
        return position >= 0 ? position : 0;
    }

    /**
     * 분석 메타데이터 생성 (디버깅 및 로깅용)
     */
    private java.util.Map<String, Object> createAnalysisMetadata(
            TextAnalysisRawResult rawResult,
            UserTextPreference userPreference,
            boolean blocked) {

        return java.util.Map.of(
            "originalScores", java.util.Map.of(
                "toxicity", rawResult.getToxicityScore(),
                "profanity", rawResult.getProfanityScore()
            ),
            "userSettings", java.util.Map.of(
                "sensitivity", userPreference.getSensitivityLevel(),
                "blockProfanity", userPreference.isBlockProfanity(),
                "customWordsCount", userPreference.getCustomBlockWords().size()
            ),
            "processingResult", java.util.Map.of(
                "blocked", blocked,
                "processedAt", LocalDateTime.now().toString(),
                "version", "1.0"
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
    public void handleBatchError(List<RedisQueueService.TextBatchItem> failedBatch, String errorMessage) {
        log.error("텍스트 배치 처리 에러 처리 시작: {} 개 작업, error={}", failedBatch.size(), errorMessage);

        for (RedisQueueService.TextBatchItem item : failedBatch) {
            try {
                sendErrorResponse(item.getJobId(), errorMessage);
            } catch (Exception e) {
                log.error("텍스트 에러 응답 전송 실패: jobId={}", item.getJobId(), e);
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
            TextAnalysisResponseDto errorResponse = TextAnalysisResponseDto.builder()
                .originalText("")
                .filteredText("")
                .detectedIssues(new ArrayList<>())
                .confidenceScore(0.0)
                .status(backend.SSAFY_PTJ2.domain.common.dto.CommonSocketDto.ProcessStatus.FAILED)
                .errorMessage(errorMessage)
                .timestamp(LocalDateTime.now())
                .build();

            socketResultSender.sendTextResult(clientSessionId, errorResponse);
            redisQueueService.removeJobMapping(jobId);

            log.info("텍스트 에러 응답 전송 완료: jobId={}, client={}", jobId, clientSessionId);
        }
    }
}