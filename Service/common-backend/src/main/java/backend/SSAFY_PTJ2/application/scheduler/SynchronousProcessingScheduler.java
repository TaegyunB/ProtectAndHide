package backend.SSAFY_PTJ2.application.scheduler;

import backend.SSAFY_PTJ2.domain.common.dto.ProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingResult;
import backend.SSAFY_PTJ2.domain.common.service.AIAnalysisClient;
import backend.SSAFY_PTJ2.domain.common.service.ProcessingScheduler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.locks.ReentrantLock;

/**
 * 동기 처리 스케줄러 구현체 - 개발자 C 담당
 *
 * TODO 개발자 C 구현 사항:
 * 1. PriorityQueue 기반 요청 큐 관리
 * 2. 뷰포트 컨텐츠 우선순위 알고리즘 구현
 * 3. AI 컨테이너별 ReentrantLock 관리
 * 4. 처리 시간 모니터링 및 통계 수집
 * 5. 요청 취소 및 타임아웃 처리
 * 6. 부하 분산 로직 (향후 확장용)
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SynchronousProcessingScheduler implements ProcessingScheduler {

    // TODO: 개발자 C가 AI 클라이언트 목록 의존성 추가
    // private final List<AIAnalysisClient> aiClients;

    // AI 컨테이너별 락 (동시 처리 방지)
    private final ReentrantLock imageAILock = new ReentrantLock();
    private final ReentrantLock textAILock = new ReentrantLock();

    // TODO: 개발자 C가 PriorityQueue 및 통계 관리 필드 추가
    // private final PriorityQueue<ProcessingRequest> requestQueue;
    // private final AtomicLong totalProcessedRequests;
    // private final AtomicLong totalProcessingTime;

    @Override
    public ProcessingResult scheduleAndProcess(ProcessingRequest request) throws ProcessingException {
        log.info("처리 요청 스케줄링 - 요청 ID: {}, 타입: {}, 우선순위: {}",
            request.getRequestId(), request.getType(), request.getPriority());

        long startTime = System.currentTimeMillis();

        try {
            // 1. 요청을 우선순위 큐에 추가 (실제로는 즉시 처리하지만 향후 확장용)
            enqueueRequest(request);

            // 2. 적절한 AI 클라이언트 선택 및 락 획득
            AIAnalysisClient client = selectAIClient(request.getType());
            ReentrantLock lock = getLockForRequestType(request.getType());

            // 3. 락을 획득하고 AI 분석 수행
            lock.lock();
            try {
                return processWithAI(request, client, startTime);
            } finally {
                lock.unlock();
            }

        } catch (Exception e) {
            long processingTime = System.currentTimeMillis() - startTime;
            log.error("처리 중 오류 발생 - 요청 ID: {}, 소요시간: {}ms",
                request.getRequestId(), processingTime, e);

            throw new ProcessingException(
                "처리 중 오류 발생: " + e.getMessage(),
                "SCHEDULER_ERROR",
                request.getType(),
                e
            );
        }
    }

    @Override
    public CompletableFuture<ProcessingResult> scheduleAndProcessAsync(ProcessingRequest request) {
        // TODO: 개발자 C 구현 (향후 확장용)
        // 비동기 처리가 필요한 경우를 위한 인터페이스

        return CompletableFuture.supplyAsync(() -> {
            try {
                return scheduleAndProcess(request);
            } catch (ProcessingException e) {
                throw new RuntimeException(e);
            }
        });
    }

    @Override
    public QueueStatus getQueueStatus() {
        // TODO: 개발자 C 구현
        // 1. 현재 큐 상태 조회
        // 2. 락 상태 확인
        // 3. 평균 처리 시간 계산

        return new QueueStatus(
            0,      // totalQueueSize
            0,      // viewportQueueSize
            0,      // normalQueueSize
            imageAILock.isLocked(),
            textAILock.isLocked(),
            0L      // averageProcessingTimeMs
        );
    }

    @Override
    public boolean cancelRequest(String requestId) {
        // TODO: 개발자 C 구현
        // 1. 큐에서 해당 요청 제거
        // 2. 처리 중인 요청은 인터럽트 (가능한 경우)

        log.info("요청 취소 시도 - 요청 ID: {}", requestId);
        return false; // 임시 구현
    }

    @Override
    public boolean isHealthy() {
        // TODO: 개발자 C 구현
        // 1. 큐 상태 확인
        // 2. AI 클라이언트들의 상태 확인
        // 3. 락 상태 점검 (데드락 방지)

        return true; // 임시 구현
    }

    /**
     * 요청을 우선순위 큐에 추가
     * TODO: 개발자 C가 실제 PriorityQueue 로직 구현
     */
    private void enqueueRequest(ProcessingRequest request) {
        // 임시 구현 - 실제로는 우선순위 큐 사용
        log.debug("요청 큐 추가 - 우선순위: {}", request.getPriority());
    }

    /**
     * 요청 타입에 따른 AI 클라이언트 선택
     * TODO: 개발자 C가 클라이언트 선택 로직 구현
     */
    private AIAnalysisClient selectAIClient(ProcessingRequest.RequestType requestType) {
        // TODO: 실제 AI 클라이언트 목록에서 선택
        return null; // 임시 구현
    }

    /**
     * 요청 타입에 따른 락 선택
     */
    private ReentrantLock getLockForRequestType(ProcessingRequest.RequestType requestType) {
        return switch (requestType) {
            case IMAGE_ANALYSIS -> imageAILock;
            case TEXT_ANALYSIS -> textAILock;
        };
    }

    /**
     * AI 클라이언트를 통한 실제 처리 수행
     * TODO: 개발자 C가 AI 분석 + 후처리 통합 로직 구현
     */
    private ProcessingResult processWithAI(
        ProcessingRequest request,
        AIAnalysisClient client,
        long startTime
    ) throws AIAnalysisClient.AIAnalysisException {

        // TODO: 실제 AI 분석 및 후처리 수행
        // 1. AI 클라이언트로 분석 수행
        // 2. PostProcessingUseCase 호출
        // 3. 결과 반환

        long processingTime = System.currentTimeMillis() - startTime;

        // 임시 구현
        return ProcessingResult.builder()
            .requestId(request.getRequestId())
            .success(true)
            .processingTimeMs(processingTime)
            .fromCache(false)
            .build();
    }
}