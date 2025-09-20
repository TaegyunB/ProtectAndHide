package backend.SSAFY_PTJ2.infrastructure.redis;

import backend.SSAFY_PTJ2.application.textfilter.TextFilterUseCase;
import backend.SSAFY_PTJ2.application.imagefilter.ImageFilterUseCase;
import backend.SSAFY_PTJ2.infrastructure.fastapi.FastApiClient;
import backend.SSAFY_PTJ2.infrastructure.fastapi.dto.TextAnalysisRawResult;
import backend.SSAFY_PTJ2.infrastructure.fastapi.dto.ImageAnalysisRawResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * 배치 처리 관리자
 *
 * 책임:
 * 1. Redis 큐에서 배치 작업 추출
 * 2. FastAPI 클라이언트를 통한 외부 API 호출
 * 3. UseCase로 결과 전달 (비즈니스 로직 위임)
 * 4. 에러 처리 및 로깅
 *
 * 호출 시점:
 * - RedisQueueService에서 큐 크기가 BATCH_SIZE에 도달할 때 자동 호출
 * - 스케줄러를 통한 주기적 호출 (미구현, 추후 확장 가능)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BatchProcessor {

    @Autowired
    private final RedisQueueService redisQueueService;

    @Autowired
    private final FastApiClient fastApiClient;

    @Autowired
    private final TextFilterUseCase textFilterUseCase;

    @Autowired
    private final ImageFilterUseCase imageFilterUseCase;

    // ========================================
    // 텍스트 배치 처리
    // ========================================

    /**
     * 텍스트 분석 배치 처리 트리거
     *
     * 처리 흐름:
     * 1. Redis 큐에서 배치 작업 추출
     * 2. FastAPI 텍스트 분석 서비스 호출 (동기)
     * 3. UseCase에 결과 전달 (비즈니스 룰 적용 위임)
     * 4. 에러 발생 시 UseCase의 에러 처리 메서드 호출
     */
    public void triggerTextBatchProcessing() {
        log.info("=== 텍스트 배치 처리 시작 ===");

        try {
            // 1. Redis 큐에서 배치 작업 추출
            List<RedisQueueService.TextBatchItem> batch = redisQueueService.getTextBatch();

            if (batch.isEmpty()) {
                log.info("텍스트 큐가 비어있음 - 배치 처리 중단");
                return;
            }

            log.info("텍스트 배치 추출 완료: {} 개 작업", batch.size());

            // 배치의 각 작업 정보 로깅 (디버깅용)
            for (int i = 0; i < batch.size(); i++) {
                RedisQueueService.TextBatchItem item = batch.get(i);
                log.debug("배치[{}]: jobId={}, content={}",
                    i,
                    item.getJobId(),
                    item.getRequest().getContent() != null ?
                        item.getRequest().getContent().substring(0, Math.min(30, item.getRequest().getContent().length())) + "..."
                        : "null"
                );
            }

            // 2. FastAPI 텍스트 분석 서비스 호출 (동기 HTTP 요청)
            log.info("FastAPI 텍스트 분석 서비스 호출 시작");
            List<TextAnalysisRawResult> rawResults = fastApiClient.analyzeTextBatch(batch);
            log.info("FastAPI 텍스트 분석 서비스 호출 완료: {} 개 결과 수신", rawResults.size());

            // 3. UseCase에 결과 전달 (비즈니스 룰 적용 및 Socket.IO 전송)
            textFilterUseCase.processAnalysisResults(rawResults);

            log.info("=== 텍스트 배치 처리 완료 ===");

        } catch (Exception e) {
            log.error("텍스트 배치 처리 중 오류 발생", e);

            // 4. 에러 발생 시 배치 전체에 대한 에러 처리
            // 이미 큐에서 제거된 작업들에 대해 에러 응답 전송
            List<RedisQueueService.TextBatchItem> failedBatch = redisQueueService.getTextBatch();
            textFilterUseCase.handleBatchError(failedBatch, "텍스트 분석 서비스 오류: " + e.getMessage());
        }
    }

    // ========================================
    // 이미지 배치 처리
    // ========================================

    /**
     * 이미지 분석 배치 처리 트리거
     *
     * 처리 흐름:
     * 1. Redis 큐에서 배치 작업 추출
     * 2. FastAPI 이미지 분석 서비스 호출 (동기)
     * 3. UseCase에 결과 전달 (비즈니스 룰 적용 위임)
     * 4. 에러 발생 시 UseCase의 에러 처리 메서드 호출
     */
    public void triggerImageBatchProcessing() {
        log.info("=== 이미지 배치 처리 시작 ===");

        try {
            // 1. Redis 큐에서 배치 작업 추출
            List<RedisQueueService.ImageBatchItem> batch = redisQueueService.getImageBatch();

            if (batch.isEmpty()) {
                log.info("이미지 큐가 비어있음 - 배치 처리 중단");
                return;
            }

            log.info("이미지 배치 추출 완료: {} 개 작업", batch.size());

            // 배치의 각 작업 정보 로깅 (이미지는 파일명과 크기만)
            for (int i = 0; i < batch.size(); i++) {
                RedisQueueService.ImageBatchItem item = batch.get(i);
                log.debug("배치[{}]: jobId={}, fileName={}, imageSize={}KB",
                    i,
                    item.getJobId(),
                    item.getRequest().getFileName() != null ? item.getRequest().getFileName() : "unknown",
                    item.getRequest().getImageData() != null ? item.getRequest().getImageData().length() / 1024 : 0
                );
            }

            // 2. FastAPI 이미지 분석 서비스 호출 (동기 HTTP 요청)
            log.info("FastAPI 이미지 분석 서비스 호출 시작");
            List<ImageAnalysisRawResult> rawResults = fastApiClient.analyzeImageBatch(batch);
            log.info("FastAPI 이미지 분석 서비스 호출 완료: {} 개 결과 수신", rawResults.size());

            // 3. UseCase에 결과 전달 (비즈니스 룰 적용 및 Socket.IO 전송)
            imageFilterUseCase.processAnalysisResults(rawResults);

            log.info("=== 이미지 배치 처리 완료 ===");

        } catch (Exception e) {
            log.error("이미지 배치 처리 중 오류 발생", e);

            // 4. 에러 발생 시 배치 전체에 대한 에러 처리
            // 이미 큐에서 제거된 작업들에 대해 에러 응답 전송
            List<RedisQueueService.ImageBatchItem> failedBatch = redisQueueService.getImageBatch();
            imageFilterUseCase.handleBatchError(failedBatch, "이미지 분석 서비스 오류: " + e.getMessage());
        }
    }

    // ========================================
    // 헬스체크 및 모니터링 (추후 확장용)
    // ========================================

    /**
     * 배치 처리 상태 확인 (모니터링용)
     * 추후 Spring Actuator나 관리 API에서 활용 가능
     *
     * @return 배치 처리 상태 정보
     */
    public BatchStatus getBatchStatus() {
        try {
            Long textQueueSize = redisQueueService.getTextQueueSize();
            Long imageQueueSize = redisQueueService.getImageQueueSize();

            return BatchStatus.builder()
                .textQueueSize(textQueueSize != null ? textQueueSize : 0)
                .imageQueueSize(imageQueueSize != null ? imageQueueSize : 0)
                .lastUpdateTime(java.time.LocalDateTime.now())
                .status("HEALTHY")
                .build();

        } catch (Exception e) {
            log.error("배치 상태 확인 중 오류 발생", e);
            return BatchStatus.builder()
                .textQueueSize(-1L)
                .imageQueueSize(-1L)
                .lastUpdateTime(java.time.LocalDateTime.now())
                .status("ERROR: " + e.getMessage())
                .build();
        }
    }

    /**
     * 배치 처리 상태 정보 DTO
     */
    public static class BatchStatus {
        private Long textQueueSize;
        private Long imageQueueSize;
        private java.time.LocalDateTime lastUpdateTime;
        private String status;

        // Builder 패턴을 위한 static 메서드
        public static BatchStatusBuilder builder() {
            return new BatchStatusBuilder();
        }

        // Getters
        public Long getTextQueueSize() { return textQueueSize; }
        public Long getImageQueueSize() { return imageQueueSize; }
        public java.time.LocalDateTime getLastUpdateTime() { return lastUpdateTime; }
        public String getStatus() { return status; }

        // Builder 클래스
        public static class BatchStatusBuilder {
            private Long textQueueSize;
            private Long imageQueueSize;
            private java.time.LocalDateTime lastUpdateTime;
            private String status;

            public BatchStatusBuilder textQueueSize(Long textQueueSize) {
                this.textQueueSize = textQueueSize;
                return this;
            }

            public BatchStatusBuilder imageQueueSize(Long imageQueueSize) {
                this.imageQueueSize = imageQueueSize;
                return this;
            }

            public BatchStatusBuilder lastUpdateTime(java.time.LocalDateTime lastUpdateTime) {
                this.lastUpdateTime = lastUpdateTime;
                return this;
            }

            public BatchStatusBuilder status(String status) {
                this.status = status;
                return this;
            }

            public BatchStatus build() {
                BatchStatus batchStatus = new BatchStatus();
                batchStatus.textQueueSize = this.textQueueSize;
                batchStatus.imageQueueSize = this.imageQueueSize;
                batchStatus.lastUpdateTime = this.lastUpdateTime;
                batchStatus.status = this.status;
                return batchStatus;
            }
        }
    }
}