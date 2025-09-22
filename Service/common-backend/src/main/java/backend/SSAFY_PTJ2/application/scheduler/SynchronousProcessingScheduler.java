package backend.SSAFY_PTJ2.application.scheduler;

import backend.SSAFY_PTJ2.domain.common.dto.ProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingResult;
import backend.SSAFY_PTJ2.domain.common.service.AIAnalysisClient;
import backend.SSAFY_PTJ2.domain.common.service.ProcessingScheduler;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.time.LocalDateTime;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.PriorityBlockingQueue;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;
import java.util.Comparator;

/**
 * 동기 처리 스케줄러 구현체 - 개발자 C 담당
 * 이미지와 텍스트 AI 컨테이너별로 분리된 우선순위 큐와 락을 관리합니다.
 * - 이미지 분석 AI 컨테이너: imageQueue + imageAILock
 * - 텍스트 분석 AI 컨테이너: textQueue + textAILock
 * 구현 사항:
 * 1. 타입별 분리된 PriorityQueue 관리
 * 2. 뷰포트 컨텐츠 우선순위 알고리즘 구현
 * 3. AI 컨테이너별 독립적인 ReentrantLock 관리
 * 4. 처리 시간 모니터링 및 통계 수집
 * 5. 요청 취소 및 타임아웃 처리
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SynchronousProcessingScheduler implements ProcessingScheduler {

    // TODO: 개발자 C가 AI 클라이언트 의존성 추가
    // 클라이언트 개발 완료되면 추가할 것
    // private final ImageAIClient imageAIClient;
    // private final TextAIClient textAIClient;

    /**
     * 우선순위 비교자: HIGH > NORMAL, 같은 우선순위면 요청 시간 순
     */
    private static final Comparator<ProcessingRequest> PRIORITY_COMPARATOR =
            Comparator.<ProcessingRequest>comparingInt(r -> r.getPriority() == ProcessingRequest.Priority.HIGH ? 0 : 1)
                    .thenComparing(ProcessingRequest::getTimestamp);

    // AI 컨테이너별 분리된 우선순위 큐
    private final PriorityBlockingQueue<ProcessingRequest> imageQueue =
            new PriorityBlockingQueue<>(100, PRIORITY_COMPARATOR);
    private final PriorityBlockingQueue<ProcessingRequest> textQueue  =
            new PriorityBlockingQueue<>(100, PRIORITY_COMPARATOR);

    // AI 컨테이너별 락 (동시 처리 방지)
    private final ReentrantLock imageAILock = new ReentrantLock();
    private final ReentrantLock textAILock = new ReentrantLock();

    // 통계 관리 필드
    private final AtomicLong totalImageRequests = new AtomicLong(0);
    private final AtomicLong totalTextRequests = new AtomicLong(0);
    private final AtomicLong totalImageProcessingTime = new AtomicLong(0);
    private final AtomicLong totalTextProcessingTime = new AtomicLong(0);
    private final AtomicLong totalImageProcessed = new AtomicLong(0);
    private final AtomicLong totalTextProcessed  = new AtomicLong(0);

    // ---- 요청ID → 결과 Future 매핑: 핸들러는 여기서 자기 요청만 기다림 ----
    private final ConcurrentMap<String, CompletableFuture<ProcessingResult>> pending = new ConcurrentHashMap<>();

    // ---- 워커 실행기 (타입별 1개) ----
    private ExecutorService imageWorkerExecutor;
    private ExecutorService textWorkerExecutor;

    // ---- 서비스 시작 시 워커 가동 ----
    @PostConstruct
    void startWorkers() {
        imageWorkerExecutor = Executors.newSingleThreadExecutor(r -> new Thread(r, "image-worker"));
        textWorkerExecutor  = Executors.newSingleThreadExecutor(r -> new Thread(r, "text-worker"));

        // TODO: 클라이언트 개발 완료되면 수정해야 함
        // 현재는 AI 클라 없음 → null 전달(더미 처리)
        imageWorkerExecutor.submit(() ->
                workerLoop(ProcessingRequest.RequestType.IMAGE_ANALYSIS, imageQueue, imageAILock, null, totalImageProcessed)
        );
        textWorkerExecutor.submit(() ->
                workerLoop(ProcessingRequest.RequestType.TEXT_ANALYSIS, textQueue, textAILock, null, totalTextProcessed)
        );
        log.info("워커 시작됨(image/text)");
    }

    @PreDestroy
    void stopWorkers() {
        imageWorkerExecutor.shutdownNow();
        textWorkerExecutor.shutdownNow();
        log.info("워커 종료 요청됨");
    }

    // ========== 핸들러가 부르는 진입점 (동기) ==========
    @Override
    public ProcessingResult scheduleAndProcess(ProcessingRequest request) throws ProcessingException {
        final long started = System.currentTimeMillis();
        log.info("스케줄 제출 - id={}, type={}, prio={}", request.getRequestId(), request.getType(), request.getPriority());

        // 1) 내 요청 결과만 기다릴 Future를 만들어 등록
        var fut = new CompletableFuture<ProcessingResult>();
        if (pending.putIfAbsent(request.getRequestId(), fut) != null) {
            throw new ProcessingException("중복 requestId", "DUP_REQ_ID", request.getType(), null);
        }

        try {
            // 2) 타입별 우선순위 큐에 넣음
            enqueueRequest(request);

            // TODO: 타임아웃 추가할 것
            // 3) (선택) 타임아웃을 주고 싶으면 get(timeout) 사용
            //    여기서는 간단히 무한대기: 실제 서비스에선 설정값으로 바꾸면 됨
            ProcessingResult result = fut.get();

            log.info("스케줄 완료 - id={}, took={}ms, ok={}",
                    request.getRequestId(), (System.currentTimeMillis() - started), result.isSuccess());
            return result;
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new ProcessingException("인터럽트", "INTERRUPTED", request.getType(), ie);
        } catch (ExecutionException ee) {
            Throwable cause = ee.getCause() != null ? ee.getCause() : ee;
            if (cause instanceof ProcessingException pe) throw pe;
            throw new ProcessingException("실행 실패", "EXEC_FAIL", request.getType(), cause);
        } finally {
            // 누수 방지
            pending.remove(request.getRequestId(), fut);
        }
    }

    // ======= 워커 루프: 큐 소비 → 락 → AI(or 더미) → future 완료 =======
    private void workerLoop(ProcessingRequest.RequestType type,
                            PriorityBlockingQueue<ProcessingRequest> queue,
                            ReentrantLock lock,
                            AIAnalysisClient clientOrNull,
                            AtomicLong processedCounter) {
        while (!Thread.currentThread().isInterrupted()) {
            try {
                ProcessingRequest next = queue.take(); // 우선순위/시간순으로 블로킹 취득

                lock.lock();
                try {
                    ProcessingResult result;
                    if (clientOrNull != null) {
                        result = processWithAI(next, clientOrNull);
                    } else {
                        // AI 미구현: 더미 성공
                        result = dummySuccess(next);
                        // 처리감 살짝 주기(테스트 가독성)
                        Thread.sleep(3);
                    }

                    completeFuture(next.getRequestId(), result);
                    processedCounter.incrementAndGet();

                } catch (AIAnalysisClient.AIAnalysisException ae) {
                    completeException(next.getRequestId(),
                            new ProcessingException("AI 오류", "AI_FAIL", type, ae));
                } finally {
                    lock.unlock();
                }
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                break;
            } catch (Exception e) {
                log.error("워커 처리 오류(type={})", type, e); // 워커는 계속 살아야 함
            }
        }
        log.warn("워커 종료(type={})", type);
    }

    // ---- Future 완료/실패 헬퍼 ----
    private void completeFuture(String requestId, ProcessingResult result) {
        var fut = pending.get(requestId);
        if (fut != null) fut.complete(result);
        else log.warn("pending future 없음 - id={}", requestId);
    }

    private void completeException(String requestId, ProcessingException ex) {
        var fut = pending.get(requestId);
        if (fut != null) fut.completeExceptionally(ex);
        else log.warn("pending future 없음(예외전달 실패) - id={}", requestId);
    }

    // ======= 현재 테스트/개발용 더미 결과 =======
    private ProcessingResult dummySuccess(ProcessingRequest req) {
        return ProcessingResult.builder()
                .requestId(req.getRequestId())
                .success(true)
                .completedAt(LocalDateTime.now())
                .processingTimeMs(0L)
                .fromCache(false)
                .build();
    }

    // ======= 실제 AI 호출 경로(시간계산 내부처리) =======
    private ProcessingResult processWithAI(ProcessingRequest req, AIAnalysisClient client)
            throws AIAnalysisClient.AIAnalysisException {
        long started = System.currentTimeMillis();
        var analysis = client.analyze(req); // 실제 분석 호출
        long took = System.currentTimeMillis() - started;

        return ProcessingResult.builder()
                .requestId(req.getRequestId())
                .success(true)
                .completedAt(LocalDateTime.now())
                .analysisResult(analysis)
                .processingTimeMs(took)
                .fromCache(false)
                .build();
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

        int imageSize = imageQueue.size();
        int textSize  = textQueue.size();

        return new QueueStatus(
                imageSize + textSize,
                0, // viewportQueueSize: 추후 HIGH 카운트 넣기
                0, // normalQueueSize : 추후 NORMAL 카운트 넣기
                imageAILock.isLocked(),
                textAILock.isLocked(),
                0L // 평균 처리시간은 후속
        );
    }

    @Override
    public boolean cancelRequest(String requestId) {
        // TODO: 개발자 C 구현
        // 1. 큐에서 해당 요청 제거
        log.info("요청 취소 시도 - 요청 ID: {}", requestId);
        boolean removed = imageQueue.removeIf(r -> r.getRequestId().equals(requestId));
        removed |= textQueue.removeIf(r -> r.getRequestId().equals(requestId));
        if (removed) {
            var fut = pending.remove(requestId);
            if (fut != null) {
                fut.completeExceptionally(
                        new ProcessingException("요청 취소됨", "CANCELLED", null, null)
                );
            }
            log.info("큐에서 요청 제거 - 요청 ID: {}", requestId);
            return true;
        }

        // 2. 처리 중인 요청은 인터럽트 (가능한 경우)
        log.warn("큐에 없음(이미 처리 중일 수 있음) - 요청 ID: {}", requestId);
        return false;
    }

    @Override
    public boolean isHealthy() {
        // TODO: 개발자 C 구현
        // 1. 큐 상태 확인
        // 2. AI 클라이언트들의 상태 확인
        // 3. 락 상태 점검 (데드락 방지)

        // 최소 구현: 워커 살아있고 락 데드락 아님 정도
        return imageWorkerExecutor != null && !imageWorkerExecutor.isShutdown()
                && textWorkerExecutor  != null && !textWorkerExecutor.isShutdown();
    }

    /**
     * 요청을 타입별 우선순위 큐에 추가
     */
    private void enqueueRequest(ProcessingRequest request) {
        PriorityBlockingQueue<ProcessingRequest> targetQueue = getQueueForRequestType(request.getType());
        targetQueue.offer(request);

        // 통계 업데이트
        updateRequestStatistics(request.getType());

        log.debug("요청 큐 추가 - 타입: {}, 우선순위: {}, 큐 크기: {}",
            request.getType(), request.getPriority(), targetQueue.size());
    }

    /**
     * 요청 타입에 따른 큐 선택
     */
    private PriorityBlockingQueue<ProcessingRequest> getQueueForRequestType(ProcessingRequest.RequestType requestType) {
        return switch (requestType) {
            case IMAGE_ANALYSIS -> imageQueue;
            case TEXT_ANALYSIS -> textQueue;
        };
    }

    /**
     * 요청 통계 업데이트
     */
    private void updateRequestStatistics(ProcessingRequest.RequestType requestType) {
        switch (requestType) {
            case IMAGE_ANALYSIS -> totalImageRequests.incrementAndGet();
            case TEXT_ANALYSIS -> totalTextRequests.incrementAndGet();
        }
    }

    /**
     * 요청 타입에 따른 AI 클라이언트 선택
     * TODO: 개발자 C가 클라이언트 선택 로직 구현
     */
    private AIAnalysisClient selectAIClient(ProcessingRequest.RequestType requestType) {
        // TODO: 개발자 C 구현
        // return switch (requestType) {
        //     case IMAGE_ANALYSIS -> imageAIClient;
        //     case TEXT_ANALYSIS -> textAIClient;
        // };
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

    private ProcessingRequest pollNext(ProcessingRequest.RequestType type) throws ProcessingException {
        var q = getQueueForRequestType(type);
        ProcessingRequest next = q.poll(); // PriorityBlockingQueue: compareTo/Comparator 순서로 꺼냄
        if (next == null) {
            throw new ProcessingException("큐에서 요청을 꺼낼 수 없음", "QUEUE_EMPTY", type, null);
        }
        log.debug("큐 poll - type={}, reqId={}, prio={}, ts={}",
                next.getType(), next.getRequestId(), next.getPriority(), next.getTimestamp());
        return next;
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