package backend.SSAFY_PTJ2.application.imagefilter;

import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterRequestDto;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterResponseDto;
import backend.SSAFY_PTJ2.infrastructure.redis.RedisQueueService;
import backend.SSAFY_PTJ2.infrastructure.socket.SocketResultSender;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;

/**
 * 이미지 캐싱 및 중복 제거 UseCase
 *
 * 책임:
 * 1. 이미지 해싱을 통한 중복 이미지 감지
 * 2. 캐시에서 기존 분석 결과 조회
 * 3. 캐시 히트 시 즉시 결과 반환 -> 결과맵에 저장
 * 4. 캐시 미스 시 작업큐에 추가
 * 5. 분석 완료 후 결과 캐싱
 *
 * 성능 효과:
 * - 중복 이미지 요청 50-70% 감소 예상
 * - FastAPI 호출 횟수 대폭 감소
 * - 사용자 응답 시간 단축 (캐시 히트 시 즉시 응답)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ImageCacheUseCase {
    @Autowired
    private final RedisQueueService redisQueueService;
    @Autowired
    private final SocketResultSender socketResultSender;

    // ========================================
    // 메인 처리 로직
    // ========================================

    /**
     * 이미지 분석 요청 처리 (캐시 확인 → 큐 추가)
     *
     * @param jobId 작업 고유 ID
     * @param request 이미지 분석 요청
     * @param clientSessionId 클라이언트 세션 ID
     */
    public void processImageRequest(String jobId, ImageFilterRequestDto request, String clientSessionId) {
        log.debug("이미지 캐시 처리 시작: jobId={}, fileName={}", jobId, request.getFileName());

        try {
            // 1. 이미지 해싱
            String imageHash = calculateImageHash(request.getImageData());
            log.debug("이미지 해시 계산 완료: jobId={}, hash={}", jobId, imageHash.substring(0, 16) + "...");

            // 2. 캐시에서 기존 결과 조회
            ImageFilterResponseDto cachedResult = getCachedResult(imageHash);

            if (cachedResult != null) {
                // 3-A. 캐시 히트: 즉시 결과 전송
                handleCacheHit(jobId, cachedResult, clientSessionId, imageHash);
            } else {
                // 3-B. 캐시 미스: 분석 큐에 추가
                handleCacheMiss(jobId, request, clientSessionId, imageHash);
            }

        } catch (Exception e) {
            log.error("이미지 캐시 처리 실패: jobId={}", jobId, e);

            // 에러 발생 시 캐시 없이 기존 로직으로 진행
            fallbackToQueueDirectly(jobId, request);
        }
    }

    // ========================================
    // 이미지 해싱 로직
    // ========================================

    /**
     * 이미지 데이터를 해싱하여 고유 식별자 생성
     *
     * 바이너리 이미지 데이터를 SHA-256으로 해싱하여 중복 검출에 사용
     *
     * @param imageData 바이너리 이미지 데이터 (Blob에서 변환된 byte[])
     * @return 이미지 해시값 (SHA-256, 64자리 hex)
     */
    private String calculateImageHash(byte[] imageData) {
        try {
            // SHA-256 해싱
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashBytes = digest.digest(imageData);

            // Hex 문자열로 변환
            StringBuilder hexString = new StringBuilder();
            for (byte b : hashBytes) {
                String hex = Integer.toHexString(0xff & b);
                if (hex.length() == 1) hexString.append('0');
                hexString.append(hex);
            }

            return hexString.toString();

        } catch (Exception e) {
            log.error("이미지 해싱 실패: length={}", imageData != null ? imageData.length : 0, e);
            throw new RuntimeException("이미지 해싱 실패", e);
        }
    }

    // ========================================
    // 캐시 조회 로직
    // ========================================

    /**
     * Redis 캐시에서 이미지 분석 결과 조회
     *
     * TODO: 구현 요구사항
     * 1. Redis Hash에서 imageHash를 키로 결과 조회
     * 2. JSON 역직렬화하여 DTO 변환
     * 3. 캐시 TTL 확인 및 갱신
     * 4. 조회 실패 시 null 반환
     *
     * @param imageHash 이미지 해시값
     * @return 캐시된 분석 결과 (없으면 null)
     */
    private ImageFilterResponseDto getCachedResult(String imageHash) {
        // TODO: 개발자 구현 필요
        try {
            String cacheKey = IMAGE_CACHE_PREFIX + imageHash;

            // Redis에서 캐시된 결과 조회
            // Object cachedData = redisTemplate.opsForValue().get(cacheKey);

            // JSON 역직렬화하여 DTO 변환
            // return objectMapper.readValue(cachedData.toString(), ImageFilterResponseDto.class);

            return null; // 임시 반환

        } catch (Exception e) {
            log.warn("캐시 조회 실패: hash={}", imageHash.substring(0, 16) + "...", e);
            return null;
        }
    }

    // ========================================
    // 캐시 히트 처리
    // ========================================

    /**
     * 캐시 히트 시 즉시 결과 전송
     *
     * TODO: 구현 요구사항
     * 1. 캐시된 결과를 현재 jobId로 업데이트
     * 2. 캐시 히트 메트릭 기록
     * 3. 클라이언트에게 즉시 결과 전송
     * 4. Redis 작업 매핑 정리
     *
     * @param jobId 현재 작업 ID
     * @param cachedResult 캐시된 분석 결과
     * @param clientSessionId 클라이언트 세션 ID
     * @param imageHash 이미지 해시값
     */
    private void handleCacheHit(String jobId, ImageFilterResponseDto cachedResult,
                               String clientSessionId, String imageHash) {
        log.info("이미지 캐시 히트: jobId={}, hash={}", jobId, imageHash.substring(0, 16) + "...");

        try {
            // TODO: 개발자 구현 필요

            // 1. 캐시된 결과를 현재 작업에 맞게 업데이트
            ImageFilterResponseDto updatedResult = updateResultForCurrentJob(cachedResult, jobId);

            // 2. 캐시 히트 메트릭 기록
            recordCacheHitMetric(imageHash);

            // 3. 클라이언트에게 즉시 결과 전송
            socketResultSender.sendImageResult(clientSessionId, updatedResult);

            // 4. Redis 작업 매핑 정리 (이미 완료된 작업이므로)
            redisQueueService.removeJobMapping(jobId);

            log.info("이미지 캐시 히트 처리 완료: jobId={}", jobId);

        } catch (Exception e) {
            log.error("캐시 히트 처리 실패: jobId={}", jobId, e);

            // 실패 시 큐로 폴백
            fallbackToQueueDirectly(jobId, null);
        }
    }

    /**
     * 캐시된 결과를 현재 작업에 맞게 업데이트
     *
     * TODO: 구현 요구사항
     * 1. timestamp를 현재 시간으로 업데이트
     * 2. 메타데이터에 캐시 히트 정보 추가
     * 3. 필요시 다른 필드 조정
     */
    private ImageFilterResponseDto updateResultForCurrentJob(ImageFilterResponseDto cachedResult, String jobId) {
        // TODO: 개발자 구현 필요
        // Builder 패턴으로 새 객체 생성하되 대부분 필드는 복사
        return cachedResult; // 임시 반환
    }

    // ========================================
    // 캐시 미스 처리
    // ========================================

    /**
     * 캐시 미스 시 분석 큐에 추가
     *
     * TODO: 구현 요구사항
     * 1. 캐시 미스 메트릭 기록
     * 2. 이미지 해시를 요청 메타데이터에 추가
     * 3. 기존 큐 로직으로 작업 추가
     * 4. 향후 캐싱을 위한 준비 작업
     *
     * @param jobId 작업 ID
     * @param request 이미지 분석 요청
     * @param clientSessionId 클라이언트 세션 ID
     * @param imageHash 이미지 해시값
     */
    private void handleCacheMiss(String jobId, ImageFilterRequestDto request,
                                String clientSessionId, String imageHash) {
        log.info("이미지 캐시 미스: jobId={}, hash={}", jobId, imageHash.substring(0, 16) + "...");

        try {
            // TODO: 개발자 구현 필요

            // 1. 캐시 미스 메트릭 기록
            recordCacheMissMetric(imageHash);

            // 2. 요청에 해시 정보 추가 (향후 캐싱용)
            addHashToRequestMetadata(request, imageHash);

            // 3. 기존 큐 로직으로 작업 추가 (의존성 주입된 서비스 사용)
            redisQueueService.mapJobToClient(jobId, clientSessionId);
            redisQueueService.addToImageQueue(jobId, request);

            log.debug("이미지 캐시 미스 처리 완료 - 큐에 추가: jobId={}", jobId);

        } catch (Exception e) {
            log.error("캐시 미스 처리 실패: jobId={}", jobId, e);
            throw e; // 상위로 전파
        }
    }

    /**
     * 요청 메타데이터에 해시 정보 추가
     *
     * TODO: 구현 요구사항
     * 1. FilterOptions에 imageHash 추가
     * 2. 분석 완료 후 캐싱을 위한 식별자로 사용
     */
    private void addHashToRequestMetadata(ImageFilterRequestDto request, String imageHash) {
        // TODO: 개발자 구현 필요
        // request.getFilterOptions().put("imageHash", imageHash);
    }

    // ========================================
    // 결과 캐싱 (분석 완료 후 호출)
    // ========================================

    /**
     * 분석 완료된 결과를 캐시에 저장
     *
     * 주의: 이 메서드는 ImageFilterUseCase에서 분석 완료 후 호출되어야 함
     *
     * TODO: 구현 요구사항
     * 1. 이미지 해시를 키로 결과 저장
     * 2. JSON 직렬화하여 Redis에 저장
     * 3. TTL 설정으로 자동 만료
     * 4. 저장 실패 시에도 메인 로직에 영향 없도록
     *
     * @param imageHash 이미지 해시값
     * @param result 분석 결과
     */
    public void cacheAnalysisResult(String imageHash, ImageFilterResponseDto result) {
        // TODO: 개발자 구현 필요
        try {
            String cacheKey = IMAGE_CACHE_PREFIX + imageHash;

            // JSON 직렬화하여 Redis에 저장
            // String resultJson = objectMapper.writeValueAsString(result);
            // redisTemplate.opsForValue().set(cacheKey, resultJson, CACHE_TTL);

            log.debug("이미지 분석 결과 캐싱 완료: hash={}", imageHash.substring(0, 16) + "...");

        } catch (Exception e) {
            log.warn("이미지 분석 결과 캐싱 실패: hash={}", imageHash.substring(0, 16) + "...", e);
            // 캐싱 실패는 메인 로직에 영향 주지 않음
        }
    }

    // ========================================
    // 폴백 및 에러 처리
    // ========================================

    /**
     * 캐시 로직 실패 시 기존 큐 로직으로 폴백
     */
    private void fallbackToQueueDirectly(String jobId, ImageFilterRequestDto request) {
        log.warn("캐시 로직 실패 - 기존 큐로 폴백: jobId={}", jobId);

        try {
            if (request != null) {
                // 원본 큐 로직 호출 (RedisQueueService 직접 사용)
                // 클라이언트 매핑은 이미 핸들러에서 처리되었을 것으로 가정
                redisQueueService.addToImageQueue(jobId, request);
            }
        } catch (Exception e) {
            log.error("폴백 처리도 실패: jobId={}", jobId, e);
        }
    }

    // ========================================
    // 메트릭 및 모니터링
    // ========================================

    /**
     * 캐시 히트 메트릭 기록
     *
     * TODO: 구현 요구사항
     * 1. Redis에 캐시 히트 카운터 증가
     * 2. 시간별 히트율 통계 기록
     * 3. 모니터링 시스템으로 메트릭 전송
     */
    private void recordCacheHitMetric(String imageHash) {
        // TODO: 개발자 구현 필요
        // 예시: redisTemplate.opsForValue().increment("cache_hit_count");
    }

    /**
     * 캐시 미스 메트릭 기록
     *
     * TODO: 구현 요구사항
     * 1. Redis에 캐시 미스 카운터 증가
     * 2. 시간별 미스율 통계 기록
     * 3. 모니터링 시스템으로 메트릭 전송
     */
    private void recordCacheMissMetric(String imageHash) {
        // TODO: 개발자 구현 필요
        // 예시: redisTemplate.opsForValue().increment("cache_miss_count");
    }

    /**
     * 캐시 통계 조회 (모니터링용)
     *
     * TODO: 구현 요구사항
     * 1. 캐시 히트율 계산
     * 2. 캐시 크기 및 메모리 사용량
     * 3. 시간별 성능 통계
     */
    public CacheStatistics getCacheStatistics() {
        // TODO: 개발자 구현 필요
        return new CacheStatistics(); // 임시 반환
    }

    // 캐시 통계 DTO
    public static class CacheStatistics {
        private double hitRate;
        private long totalRequests;
        private long cacheSize;
        private long memoryUsageBytes;

        // getters/setters 생략
    }
}