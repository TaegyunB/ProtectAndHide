package backend.SSAFY_PTJ2.infrastructure.redis;

import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAnalysisRequestDto;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterRequestDto;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

/**
 * Redis 기반 큐 관리 서비스
 *
 * 책임:
 * 1. 작업-클라이언트 매핑 관리 (Redis Hash)
 * 2. 텍스트/이미지 분석 큐 관리 (Redis List)
 * 3. 배치 처리 트리거 조건 확인
 *
 * Redis 자료구조:
 * - Hash: job_client_mapping (jobId -> clientSessionId 매핑)
 * - List: text_analysis_queue (텍스트 분석 작업 큐)
 * - List: image_analysis_queue (이미지 분석 작업 큐)
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RedisQueueService {

    @Autowired
    private final RedisTemplate<String, Object> redisTemplate;

    @Autowired
    private final ObjectMapper objectMapper;

    @Autowired
    private final BatchProcessor batchProcessor;

    // ========================================
    // Redis Key 상수 정의
    // ========================================
    private static final String TEXT_QUEUE = "text_analysis_queue";
    private static final String IMAGE_QUEUE = "image_analysis_queue";
    private static final String JOB_CLIENT_MAP = "job_client_mapping";

    // 배치 처리 기준 크기 (환경변수로 설정 가능하도록 개선 예정)
    private static final int BATCH_SIZE = 5;

    // ========================================
    // 작업-클라이언트 매핑 관리
    // ========================================

    /**
     * 작업 ID와 클라이언트 세션 ID 매핑 저장
     * Redis Hash 사용: HSET job_client_mapping jobId clientSessionId
     *
     * @param jobId 작업 고유 ID (UUID)
     * @param clientSessionId 클라이언트 세션 ID
     */
    public void mapJobToClient(String jobId, String clientSessionId) {
        try {
            // Redis Hash에 매핑 저장
            redisTemplate.opsForHash().put(JOB_CLIENT_MAP, jobId, clientSessionId);

            // TTL 설정 (1시간 후 자동 삭제) - 메모리 누수 방지
            redisTemplate.expire(JOB_CLIENT_MAP, java.time.Duration.ofHours(1));

            log.debug("작업-클라이언트 매핑 저장 완료: {} -> {}", jobId, clientSessionId);

        } catch (Exception e) {
            log.error("작업-클라이언트 매핑 저장 실패: jobId={}, clientId={}", jobId, clientSessionId, e);
            throw new RuntimeException("Redis 매핑 저장 실패", e);
        }
    }

    /**
     * 작업 ID로 클라이언트 세션 ID 조회
     * Redis Hash 사용: HGET job_client_mapping jobId
     *
     * @param jobId 작업 고유 ID
     * @return 클라이언트 세션 ID (없으면 null)
     */
    public String getClientByJobId(String jobId) {
        try {
            String clientSessionId = (String) redisTemplate.opsForHash().get(JOB_CLIENT_MAP, jobId);

            if (clientSessionId == null) {
                log.warn("작업 매핑을 찾을 수 없음: jobId={}", jobId);
            }

            return clientSessionId;

        } catch (Exception e) {
            log.error("작업 매핑 조회 실패: jobId={}", jobId, e);
            return null;
        }
    }

    /**
     * 완료된 작업의 매핑 제거
     * Redis Hash 사용: HDEL job_client_mapping jobId
     *
     * @param jobId 완료된 작업 ID
     */
    public void removeJobMapping(String jobId) {
        try {
            Long removedCount = redisTemplate.opsForHash().delete(JOB_CLIENT_MAP, jobId);

            if (removedCount > 0) {
                log.debug("작업 매핑 제거 완료: jobId={}", jobId);
            } else {
                log.warn("제거할 작업 매핑이 없음: jobId={}", jobId);
            }

        } catch (Exception e) {
            log.error("작업 매핑 제거 실패: jobId={}", jobId, e);
        }
    }

    // ========================================
    // 텍스트 분석 큐 관리
    // ========================================

    /**
     * 텍스트 분석 큐에 작업 추가
     * Redis List 사용: LPUSH text_analysis_queue "jobId:requestData"
     *
     * @param jobId 작업 고유 ID
     * @param request 텍스트 분석 요청 DTO
     */
    public void addToTextQueue(String jobId, TextAnalysisRequestDto request) {
        try {
            // 작업 데이터를 JSON으로 직렬화
            String requestJson = objectMapper.writeValueAsString(request);
            String queueData = jobId + ":" + requestJson;

            // Redis List의 왼쪽에 추가 (FIFO 큐 구현)
            redisTemplate.opsForList().leftPush(TEXT_QUEUE, queueData);

            // 현재 큐 크기 확인
            Long queueSize = redisTemplate.opsForList().size(TEXT_QUEUE);
            log.info("텍스트 큐에 작업 추가: jobId={}, 현재 큐 크기={}", jobId, queueSize);

            // 배치 크기에 도달하면 배치 처리 트리거
            if (queueSize != null && queueSize >= BATCH_SIZE) {
                log.info("텍스트 배치 처리 트리거: 큐 크기={}/{}", queueSize, BATCH_SIZE);
                batchProcessor.triggerTextBatchProcessing();
            }

        } catch (Exception e) {
            log.error("텍스트 큐 추가 실패: jobId={}", jobId, e);
            throw new RuntimeException("Redis 텍스트 큐 추가 실패", e);
        }
    }

    /**
     * 텍스트 분석 큐에서 배치 크기만큼 작업 조회 및 제거
     * Redis List 사용: RPOP text_analysis_queue (오른쪽에서 제거 - FIFO)
     *
     * @return 배치 작업 리스트
     */
    public java.util.List<TextBatchItem> getTextBatch() {
        java.util.List<TextBatchItem> batch = new java.util.ArrayList<>();

        try {
            // 배치 크기만큼 작업을 큐에서 제거
            for (int i = 0; i < BATCH_SIZE; i++) {
                String queueData = (String) redisTemplate.opsForList().rightPop(TEXT_QUEUE);

                if (queueData == null) {
                    break; // 큐가 비어있으면 중단
                }

                // "jobId:requestData" 형태의 데이터 파싱
                String[] parts = queueData.split(":", 2);
                if (parts.length != 2) {
                    log.warn("잘못된 큐 데이터 형식: {}", queueData);
                    continue;
                }

                String jobId = parts[0];
                String requestJson = parts[1];

                // JSON을 DTO로 역직렬화
                TextAnalysisRequestDto request = objectMapper.readValue(requestJson, TextAnalysisRequestDto.class);

                batch.add(new TextBatchItem(jobId, request));
            }

            log.debug("텍스트 배치 조회 완료: {} 개 작업", batch.size());

        } catch (Exception e) {
            log.error("텍스트 배치 조회 실패", e);
            throw new RuntimeException("Redis 텍스트 배치 조회 실패", e);
        }

        return batch;
    }

    // ========================================
    // 이미지 분석 큐 관리
    // ========================================

    /**
     * 이미지 분석 큐에 작업 추가
     * Redis List 사용: LPUSH image_analysis_queue "jobId:requestData"
     *
     * @param jobId 작업 고유 ID
     * @param request 이미지 분석 요청 DTO
     */
    public void addToImageQueue(String jobId, ImageFilterRequestDto request) {
        try {
            // 작업 데이터를 JSON으로 직렬화
            String requestJson = objectMapper.writeValueAsString(request);
            String queueData = jobId + ":" + requestJson;

            // Redis List의 왼쪽에 추가
            redisTemplate.opsForList().leftPush(IMAGE_QUEUE, queueData);

            // 현재 큐 크기 확인
            Long queueSize = redisTemplate.opsForList().size(IMAGE_QUEUE);
            log.info("이미지 큐에 작업 추가: jobId={}, 현재 큐 크기={}", jobId, queueSize);

            // 배치 크기에 도달하면 배치 처리 트리거
            if (queueSize != null && queueSize >= BATCH_SIZE) {
                log.info("이미지 배치 처리 트리거: 큐 크기={}/{}", queueSize, BATCH_SIZE);
                batchProcessor.triggerImageBatchProcessing();
            }

        } catch (Exception e) {
            log.error("이미지 큐 추가 실패: jobId={}", jobId, e);
            throw new RuntimeException("Redis 이미지 큐 추가 실패", e);
        }
    }

    /**
     * 이미지 분석 큐에서 배치 크기만큼 작업 조회 및 제거
     * Redis List 사용: RPOP image_analysis_queue
     *
     * @return 배치 작업 리스트
     */
    public java.util.List<ImageBatchItem> getImageBatch() {
        java.util.List<ImageBatchItem> batch = new java.util.ArrayList<>();

        try {
            // 배치 크기만큼 작업을 큐에서 제거
            for (int i = 0; i < BATCH_SIZE; i++) {
                String queueData = (String) redisTemplate.opsForList().rightPop(IMAGE_QUEUE);

                if (queueData == null) {
                    break; // 큐가 비어있으면 중단
                }

                // "jobId:requestData" 형태의 데이터 파싱
                String[] parts = queueData.split(":", 2);
                if (parts.length != 2) {
                    log.warn("잘못된 이미지 큐 데이터 형식: {}", queueData);
                    continue;
                }

                String jobId = parts[0];
                String requestJson = parts[1];

                // JSON을 DTO로 역직렬화
                ImageFilterRequestDto request = objectMapper.readValue(requestJson, ImageFilterRequestDto.class);

                batch.add(new ImageBatchItem(jobId, request));
            }

            log.debug("이미지 배치 조회 완료: {} 개 작업", batch.size());

        } catch (Exception e) {
            log.error("이미지 배치 조회 실패", e);
            throw new RuntimeException("Redis 이미지 배치 조회 실패", e);
        }

        return batch;
    }

    // ========================================
    // 배치 아이템 내부 클래스
    // ========================================

    /**
     * 텍스트 배치 처리를 위한 작업 아이템
     */
    public static class TextBatchItem {
        private final String jobId;
        private final TextAnalysisRequestDto request;

        public TextBatchItem(String jobId, TextAnalysisRequestDto request) {
            this.jobId = jobId;
            this.request = request;
        }

        public String getJobId() { return jobId; }
        public TextAnalysisRequestDto getRequest() { return request; }
    }

    /**
     * 이미지 배치 처리를 위한 작업 아이템
     */
    public static class ImageBatchItem {
        private final String jobId;
        private final ImageFilterRequestDto request;

        public ImageBatchItem(String jobId, ImageFilterRequestDto request) {
            this.jobId = jobId;
            this.request = request;
        }

        public String getJobId() { return jobId; }
        public ImageFilterRequestDto getRequest() { return request; }
    }

    // ========================================
    // 큐 모니터링 메서드 (BatchProcessor용)
    // ========================================

    /**
     * 텍스트 큐의 현재 크기 조회
     */
    public Long getTextQueueSize() {
        return redisTemplate.opsForList().size(TEXT_QUEUE);
    }

    /**
     * 이미지 큐의 현재 크기 조회
     */
    public Long getImageQueueSize() {
        return redisTemplate.opsForList().size(IMAGE_QUEUE);
    }
}