package backend.SSAFY_PTJ2.infrastructure.user;

import backend.SSAFY_PTJ2.infrastructure.user.dto.UserTextPreference;
import backend.SSAFY_PTJ2.infrastructure.user.dto.UserImagePreference;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 사용자 개인설정 관리 서비스
 *
 * 책임:
 * 1. Redis에서 사용자별 텍스트/이미지 필터링 설정 조회
 * 2. 사용자 설정 저장 및 업데이트
 * 3. 기본값 처리 및 설정 유효성 검증
 * 4. 설정 캐싱 및 성능 최적화
 *
 * Redis 자료구조:
 * - Hash: user_text_preference:{clientSessionId}
 * - Hash: user_image_preference:{clientSessionId}
 *
 * 데이터 형태:
 * user_text_preference:session123 = {
 *   "sensitivityLevel": 0.7,
 *   "blockProfanity": true,
 *   "customBlockWords": ["단어1", "단어2"]
 * }
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class UserPreferenceService {

    @Autowired
    private final RedisTemplate<String, Object> redisTemplate;

    @Autowired
    private final ObjectMapper objectMapper;

    // ========================================
    // Redis Key 상수 정의
    // ========================================
    private static final String USER_TEXT_PREF_PREFIX = "user_text_preference:";
    private static final String USER_IMAGE_PREF_PREFIX = "user_image_preference:";

    // 설정 TTL (24시간) - 메모리 효율성을 위해
    private static final java.time.Duration PREFERENCE_TTL = java.time.Duration.ofHours(24);

    // ========================================
    // 텍스트 필터링 설정 관리
    // ========================================

    /**
     * 사용자의 텍스트 필터링 설정 조회
     *
     * @param clientSessionId 클라이언트 세션 ID
     * @return 사용자 텍스트 필터링 설정 (없으면 기본값)
     */
    public UserTextPreference getTextPreference(String clientSessionId) {
        String redisKey = USER_TEXT_PREF_PREFIX + clientSessionId;

        try {
            // Redis Hash에서 사용자 설정 조회
            Map<Object, Object> prefMap = redisTemplate.opsForHash().entries(redisKey);

            if (prefMap.isEmpty()) {
                log.debug("텍스트 설정 없음, 기본값 사용: client={}", clientSessionId);
                return UserTextPreference.getDefault();
            }

            // Redis 데이터를 DTO로 변환
            UserTextPreference preference = convertToTextPreference(prefMap);

            // 설정 유효성 검증
            if (!preference.isValid()) {
                log.warn("유효하지 않은 텍스트 설정, 기본값 사용: client={}", clientSessionId);
                return UserTextPreference.getDefault();
            }

            log.debug("텍스트 설정 조회 성공: client={}, sensitivity={}",
                clientSessionId, preference.getSensitivityLevel());

            return preference;

        } catch (Exception e) {
            log.error("텍스트 설정 조회 실패, 기본값 사용: client={}", clientSessionId, e);
            return UserTextPreference.getDefault();
        }
    }

    /**
     * 사용자의 텍스트 필터링 설정 저장
     *
     * @param clientSessionId 클라이언트 세션 ID
     * @param preference 저장할 텍스트 필터링 설정
     */
    public void saveTextPreference(String clientSessionId, UserTextPreference preference) {
        if (!preference.isValid()) {
            throw new IllegalArgumentException("유효하지 않은 텍스트 설정: " + preference);
        }

        String redisKey = USER_TEXT_PREF_PREFIX + clientSessionId;

        try {
            // DTO를 Redis Hash 형태로 변환
            Map<String, Object> prefMap = convertFromTextPreference(preference);

            // Redis에 설정 저장
            redisTemplate.opsForHash().putAll(redisKey, prefMap);

            // TTL 설정
            redisTemplate.expire(redisKey, PREFERENCE_TTL);

            log.info("텍스트 설정 저장 완료: client={}, sensitivity={}",
                clientSessionId, preference.getSensitivityLevel());

        } catch (Exception e) {
            log.error("텍스트 설정 저장 실패: client={}", clientSessionId, e);
            throw new RuntimeException("텍스트 설정 저장 실패", e);
        }
    }

    // ========================================
    // 이미지 필터링 설정 관리
    // ========================================

    /**
     * 사용자의 이미지 필터링 설정 조회
     *
     * @param clientSessionId 클라이언트 세션 ID
     * @return 사용자 이미지 필터링 설정 (없으면 기본값)
     */
    public UserImagePreference getImagePreference(String clientSessionId) {
        String redisKey = USER_IMAGE_PREF_PREFIX + clientSessionId;

        try {
            // Redis Hash에서 사용자 설정 조회
            Map<Object, Object> prefMap = redisTemplate.opsForHash().entries(redisKey);

            if (prefMap.isEmpty()) {
                log.debug("이미지 설정 없음, 기본값 사용: client={}", clientSessionId);
                return UserImagePreference.getDefault();
            }

            // Redis 데이터를 DTO로 변환
            UserImagePreference preference = convertToImagePreference(prefMap);

            // 설정 유효성 검증
            if (!preference.isValid()) {
                log.warn("유효하지 않은 이미지 설정, 기본값 사용: client={}", clientSessionId);
                return UserImagePreference.getDefault();
            }

            log.debug("이미지 설정 조회 성공: client={}, filterLevel={}",
                clientSessionId, preference.getFilterLevel());

            return preference;

        } catch (Exception e) {
            log.error("이미지 설정 조회 실패, 기본값 사용: client={}", clientSessionId, e);
            return UserImagePreference.getDefault();
        }
    }

    /**
     * 사용자의 이미지 필터링 설정 저장
     *
     * @param clientSessionId 클라이언트 세션 ID
     * @param preference 저장할 이미지 필터링 설정
     */
    public void saveImagePreference(String clientSessionId, UserImagePreference preference) {
        if (!preference.isValid()) {
            throw new IllegalArgumentException("유효하지 않은 이미지 설정: " + preference);
        }

        String redisKey = USER_IMAGE_PREF_PREFIX + clientSessionId;

        try {
            // DTO를 Redis Hash 형태로 변환
            Map<String, Object> prefMap = convertFromImagePreference(preference);

            // Redis에 설정 저장
            redisTemplate.opsForHash().putAll(redisKey, prefMap);

            // TTL 설정
            redisTemplate.expire(redisKey, PREFERENCE_TTL);

            log.info("이미지 설정 저장 완료: client={}, filterLevel={}",
                clientSessionId, preference.getFilterLevel());

        } catch (Exception e) {
            log.error("이미지 설정 저장 실패: client={}", clientSessionId, e);
            throw new RuntimeException("이미지 설정 저장 실패", e);
        }
    }

    // ========================================
    // 일괄 설정 관리 (편의 메서드)
    // ========================================

    /**
     * 사용자의 모든 필터링 설정을 한 번에 저장
     *
     * @param clientSessionId 클라이언트 세션 ID
     * @param textPreference 텍스트 필터링 설정
     * @param imagePreference 이미지 필터링 설정
     */
    public void saveAllPreferences(String clientSessionId,
                                   UserTextPreference textPreference,
                                   UserImagePreference imagePreference) {
        try {
            saveTextPreference(clientSessionId, textPreference);
            saveImagePreference(clientSessionId, imagePreference);

            log.info("전체 설정 저장 완료: client={}", clientSessionId);

        } catch (Exception e) {
            log.error("전체 설정 저장 실패: client={}", clientSessionId, e);
            throw new RuntimeException("전체 설정 저장 실패", e);
        }
    }

    /**
     * 사용자의 모든 필터링 설정 삭제
     *
     * @param clientSessionId 클라이언트 세션 ID
     */
    public void deleteAllPreferences(String clientSessionId) {
        try {
            String textKey = USER_TEXT_PREF_PREFIX + clientSessionId;
            String imageKey = USER_IMAGE_PREF_PREFIX + clientSessionId;

            redisTemplate.delete(textKey);
            redisTemplate.delete(imageKey);

            log.info("전체 설정 삭제 완료: client={}", clientSessionId);

        } catch (Exception e) {
            log.error("전체 설정 삭제 실패: client={}", clientSessionId, e);
        }
    }

    // ========================================
    // 데이터 변환 유틸리티 메서드
    // ========================================

    /**
     * Redis Hash 데이터를 UserTextPreference로 변환
     */
    private UserTextPreference convertToTextPreference(Map<Object, Object> prefMap) {
        try {
            double sensitivityLevel = Double.parseDouble(prefMap.get("sensitivityLevel").toString());
            boolean blockProfanity = Boolean.parseBoolean(prefMap.get("blockProfanity").toString());
            boolean enableLengthBasedFiltering = Boolean.parseBoolean(
                prefMap.getOrDefault("enableLengthBasedFiltering", "false").toString());
            boolean enableContextualAnalysis = Boolean.parseBoolean(
                prefMap.getOrDefault("enableContextualAnalysis", "false").toString());

            // customBlockWords는 JSON 배열로 저장되어 있음
            List<String> customBlockWords = new ArrayList<>();
            Object customWordsObj = prefMap.get("customBlockWords");
            if (customWordsObj != null) {
                customBlockWords = objectMapper.readValue(
                    customWordsObj.toString(),
                    new TypeReference<List<String>>() {}
                );
            }

            return UserTextPreference.builder()
                .sensitivityLevel(sensitivityLevel)
                .blockProfanity(blockProfanity)
                .customBlockWords(customBlockWords)
                .enableLengthBasedFiltering(enableLengthBasedFiltering)
                .enableContextualAnalysis(enableContextualAnalysis)
                .build();

        } catch (Exception e) {
            log.error("텍스트 설정 변환 실패", e);
            throw new RuntimeException("텍스트 설정 변환 실패", e);
        }
    }

    /**
     * UserTextPreference를 Redis Hash 데이터로 변환
     */
    private Map<String, Object> convertFromTextPreference(UserTextPreference preference) {
        try {
            return Map.of(
                "sensitivityLevel", preference.getSensitivityLevel(),
                "blockProfanity", preference.isBlockProfanity(),
                "customBlockWords", objectMapper.writeValueAsString(preference.getCustomBlockWords()),
                "enableLengthBasedFiltering", preference.isEnableLengthBasedFiltering(),
                "enableContextualAnalysis", preference.isEnableContextualAnalysis(),
                "updatedAt", java.time.LocalDateTime.now().toString()
            );

        } catch (Exception e) {
            log.error("텍스트 설정 변환 실패", e);
            throw new RuntimeException("텍스트 설정 변환 실패", e);
        }
    }

    /**
     * Redis Hash 데이터를 UserImagePreference로 변환
     */
    private UserImagePreference convertToImagePreference(Map<Object, Object> prefMap) {
        try {
            UserImagePreference.FilterLevel filterLevel = UserImagePreference.FilterLevel.valueOf(
                prefMap.get("filterLevel").toString());
            boolean blockAdultContent = Boolean.parseBoolean(prefMap.get("blockAdultContent").toString());
            boolean blockViolence = Boolean.parseBoolean(prefMap.get("blockViolence").toString());
            boolean blockSpam = Boolean.parseBoolean(
                prefMap.getOrDefault("blockSpam", "false").toString());
            boolean enableResolutionBasedFiltering = Boolean.parseBoolean(
                prefMap.getOrDefault("enableResolutionBasedFiltering", "false").toString());
            boolean enableRegionBasedAnalysis = Boolean.parseBoolean(
                prefMap.getOrDefault("enableRegionBasedAnalysis", "false").toString());
            int smallImageThresholdKB = Integer.parseInt(
                prefMap.getOrDefault("smallImageThresholdKB", "50").toString());

            return UserImagePreference.builder()
                .filterLevel(filterLevel)
                .blockAdultContent(blockAdultContent)
                .blockViolence(blockViolence)
                .blockSpam(blockSpam)
                .enableResolutionBasedFiltering(enableResolutionBasedFiltering)
                .enableRegionBasedAnalysis(enableRegionBasedAnalysis)
                .smallImageThresholdKB(smallImageThresholdKB)
                .build();

        } catch (Exception e) {
            log.error("이미지 설정 변환 실패", e);
            throw new RuntimeException("이미지 설정 변환 실패", e);
        }
    }

    /**
     * UserImagePreference를 Redis Hash 데이터로 변환
     */
    private Map<String, Object> convertFromImagePreference(UserImagePreference preference) {
        try {
            return Map.of(
                "filterLevel", preference.getFilterLevel().toString(),
                "blockAdultContent", preference.isBlockAdultContent(),
                "blockViolence", preference.isBlockViolence(),
                "blockSpam", preference.isBlockSpam(),
                "enableResolutionBasedFiltering", preference.isEnableResolutionBasedFiltering(),
                "enableRegionBasedAnalysis", preference.isEnableRegionBasedAnalysis(),
                "smallImageThresholdKB", preference.getSmallImageThresholdKB(),
                "updatedAt", java.time.LocalDateTime.now().toString()
            );

        } catch (Exception e) {
            log.error("이미지 설정 변환 실패", e);
            throw new RuntimeException("이미지 설정 변환 실패", e);
        }
    }
}