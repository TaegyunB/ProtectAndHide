package backend.SSAFY_PTJ2.application.scheduler;

import backend.SSAFY_PTJ2.domain.common.dto.ProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingResult;
import backend.SSAFY_PTJ2.domain.common.service.AIAnalysisClient;
import backend.SSAFY_PTJ2.domain.common.service.ProcessingScheduler;
import jakarta.annotation.PreDestroy;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Map.Entry;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Service;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.PriorityBlockingQueue;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;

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
 * 5. 요청 취소 처리 (단일, sessionId 기준, sessionId와 url 기준)
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SynchronousProcessingScheduler implements ProcessingScheduler {

    // ===== 설정값 =====
    @Value("${scheduler.image.max-queue-size:1000000}")
    private int imageMaxQueueSize;

    @Value("${scheduler.text.max-queue-size:1000000}")
    private int textMaxQueueSize;

    // 타입별 적재량 상한(큐에 있거나 실행 중인 건 전부 포함)
    private Semaphore imagePermits;
    private Semaphore textPermits;

    // TODO: 개발자 C가 AI 클라이언트 의존성 추가
    // 클라이언트 개발 완료되면 추가할 것
    // private final ImageAIClient imageAIClient;
    // private final TextAIClient textAIClient;

    // AI 컨테이너별 분리된 우선순위 큐
    private final PriorityBlockingQueue<ProcessingRequest> imageQueue =
            new PriorityBlockingQueue<>(100);
    private final PriorityBlockingQueue<ProcessingRequest> textQueue  =
            new PriorityBlockingQueue<>(100);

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
    //@PostConstruct
    @EventListener(ApplicationReadyEvent.class)
    void startWorkers() {
        // 1) 세마포어 초기화 — 상한을 설정값으로
        imagePermits = new Semaphore(imageMaxQueueSize, false);
        textPermits  = new Semaphore(textMaxQueueSize,  false);

        // 2) 워커 시작
        imageWorkerExecutor = Executors.newSingleThreadExecutor(new NamedThreadFactory("image-worker"));
        textWorkerExecutor  = Executors.newSingleThreadExecutor(new NamedThreadFactory("text-worker"));

        // TODO: 클라이언트 개발 완료되면 수정해야 함
        // 현재는 AI 클라 없음 → null 전달(더미 처리)
        imageWorkerExecutor.submit(() ->
                workerLoop(ProcessingRequest.RequestType.IMAGE_ANALYSIS, imageQueue, imageAILock, null)
        );
        textWorkerExecutor.submit(() ->
                workerLoop(ProcessingRequest.RequestType.TEXT_ANALYSIS, textQueue, textAILock, null)
        );
        log.info("워커 시작됨(image/text)");
    }

    @PreDestroy
    public void stopWorkers() {
        log.info("Stopping workers...");
        shutdownExecutor(imageWorkerExecutor, "image");
        shutdownExecutor(textWorkerExecutor, "text");
        log.info("Workers stopped.");
    }

    private void shutdownExecutor(ExecutorService exec, String name) {
        if (exec == null) return;
        exec.shutdownNow(); // 인터럽트 즉시 발행
        try {
            if (!exec.awaitTermination(2, TimeUnit.SECONDS)) {
                log.warn("{}-worker: 종료가 2초 내 완료되지 않음", name);
            } else {
                log.info("{}-worker: 정상 종료", name);
            }
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }

    // ========== 핸들러가 부르는 진입점 (동기) ==========
    @Override
    public ProcessingResult scheduleAndProcess(ProcessingRequest request) throws ProcessingException {
        final long started = System.currentTimeMillis();
        log.info("스케줄 제출 - id={}, type={}, prio={}", request.getRequestId(), request.getType(), request.getPriority());

        // 1) 내 요청 결과만 기다릴 Future를 만들어 등록
        CompletableFuture<ProcessingResult> fut = new CompletableFuture<>();
        if (pending.putIfAbsent(request.getRequestId(), fut) != null) {
            throw new ProcessingException("중복 requestId", "DUP_REQ_ID", request.getType(), null);
        }

        try {
            // ---- 타입별 세마포어에서 permit 선점 ----
            Semaphore sem = (request.getType() == ProcessingRequest.RequestType.IMAGE_ANALYSIS)
                    ? imagePermits : textPermits;
            if (sem == null) {
                throw new ProcessingException("세마포어 미초기화", "INIT_ERROR", request.getType(), null);
            }
            if (!sem.tryAcquire()) { // 즉시 거절
                pending.remove(request.getRequestId());
                throw new ProcessingException("큐 용량 초과", "Q_CAP_EXCEEDED", request.getType(), null);
            }

            // 취소/반납용 메타 등록
            this.indexByReqId.put(
                    request.getRequestId(),
                    new ReqIndex(request.getSessionId(), request.getPageUrl(), request.getType())
            );

            // 2) 타입별 우선순위 큐에 넣음
            enqueueRequest(request);

            // 3) 타임아웃 없이 대기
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
        }
    }

    // ======= 워커 루프: 큐 소비 → 락 → AI(or 더미) → future 완료 =======
    private void workerLoop(ProcessingRequest.RequestType type,
                            PriorityBlockingQueue<ProcessingRequest> queue,
                            ReentrantLock lock,
                            AIAnalysisClient clientOrNull) {
        while (!Thread.currentThread().isInterrupted()) {
            try {
                ProcessingRequest next = queue.take(); // 우선순위/시간순으로 블로킹 취득

                // 취소/타임아웃 등으로 대기자가 없으면 스킵
                if (!pending.containsKey(next.getRequestId())) {
                    ReqIndex meta = indexByReqId.remove(next.getRequestId());
                    if (meta != null) releasePermitByMeta(meta);
                    log.debug("Skip stale req id={}", next.getRequestId());
                    continue;
                }

                lock.lock();
                try {
                    ProcessingResult result;
                    if (clientOrNull != null) {
                        result = processWithAI(next, clientOrNull);
                    } else {
                        // AI 미구현: 더미 성공
                        result = dummySuccess(next);
                        // TODO: 지워야 함(테스트 가독성용 짧은 지연)
                        Thread.sleep(3);
                    }

                    completeFuture(next.getRequestId(), result);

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

    // ---- permit 반납 헬퍼 ----
    private void releasePermitByMeta(ReqIndex meta) {
        if (meta == null) return;
        Semaphore sem = (meta.type() == ProcessingRequest.RequestType.IMAGE_ANALYSIS)
                ? this.imagePermits : this.textPermits;
        if (sem != null) {
            sem.release();
        }
    }

    // ---- Future 완료/실패 헬퍼 ----
    private void completeFuture(String requestId, ProcessingResult result) {
        CompletableFuture<ProcessingResult> fut = this.pending.remove(requestId);
        ReqIndex meta = this.indexByReqId.remove(requestId);
        releasePermitByMeta(meta);
        if (fut != null) {
            fut.complete(result);
        } else {
            log.debug("pending future 없음(이미 취소/완료) - id={}", requestId);
        }
    }

    private void completeException(String requestId, ProcessingException ex) {
        CompletableFuture<ProcessingResult> fut = this.pending.remove(requestId);
        ReqIndex meta = this.indexByReqId.remove(requestId);
        releasePermitByMeta(meta);
        if (fut != null) {
            fut.completeExceptionally(ex);
        } else {
            log.debug("pending future 없음(이미 취소/완료) - id={}", requestId);
        }
    }

    // ======= 현재 테스트/개발용 더미 결과 =======
    private ProcessingResult dummySuccess(ProcessingRequest req) {
        accumulateStats(req.getType(), 0L);
        return ProcessingResult.builder()
                .requestId(req.getRequestId())
                .success(true)
                .completedAt(LocalDateTime.now())
                .processingTimeMs(0L)
                .fromCache(false)
                .build();
    }

    /**
     * AI 클라이언트를 통한 실제 처리 수행
     */
    private ProcessingResult processWithAI(ProcessingRequest req,
                                           AIAnalysisClient client) throws AIAnalysisClient.AIAnalysisException {
        // TODO: 실제 AI 분석 및 후처리 수행
        // 1. AI 클라이언트로 분석 수행
        // 2. PostProcessingUseCase 호출
        // 3. 결과 반환
        long started = System.currentTimeMillis();
        var analysis = client.analyze(req); // 실제 분석 호출
        long took = System.currentTimeMillis() - started;

        accumulateStats(req.getType(), took);

        return ProcessingResult.builder()
                .requestId(req.getRequestId())
                .success(true)
                .completedAt(LocalDateTime.now())
                .analysisResult(analysis)
                .processingTimeMs(took)
                .fromCache(false)
                .build();
    }

    private void accumulateStats(ProcessingRequest.RequestType type, long tookMs) {
        if (type == ProcessingRequest.RequestType.IMAGE_ANALYSIS) {
            totalImageProcessingTime.addAndGet(tookMs);
            totalImageProcessed.incrementAndGet();
        } else {
            totalTextProcessingTime.addAndGet(tookMs);
            totalTextProcessed.incrementAndGet();
        }
    }

    @Override
    public QueueStatus getQueueStatus() {
        // TODO: 개발자 C 구현
        // 1. 현재 큐 상태 조회
        // 2. 락 상태 확인
        // 3. 평균 처리 시간 계산

        int imageSize = imageQueue.size();
        int textSize  = textQueue.size();

        long imageHigh = imageQueue.stream().filter(r -> r.getPriority() == ProcessingRequest.Priority.HIGH).count();
        long textHigh  = textQueue.stream().filter(r -> r.getPriority() == ProcessingRequest.Priority.HIGH).count();
        long highTotal = imageHigh + textHigh;
        long normalTotal = (imageSize + textSize) - highTotal;

        long totalProc = totalImageProcessed.get() + totalTextProcessed.get();
        long overallAvg = totalProc == 0 ? 0
                : (totalImageProcessingTime.get() + totalTextProcessingTime.get()) / totalProc;

        return new QueueStatus(
                imageSize + textSize,
                (int) highTotal,
                (int) normalTotal,
                imageAILock.isLocked(),
                textAILock.isLocked(),
                overallAvg
        );
    }

    @Override
    public boolean cancelRequest(String requestId) {
        log.info("요청 취소 시도 - 요청 ID: {}", requestId);

        CompletableFuture<ProcessingResult> fut = pending.remove(requestId);
        ReqIndex meta = this.indexByReqId.remove(requestId);
        boolean removed = removeFromQueuesById(requestId);

        if (meta != null && (removed || fut != null)) {
            releasePermitByMeta(meta); // 큐 또는 실행 중이던 건만 반납
        }
        if (fut != null) {
            ProcessingRequest.RequestType type = (meta != null) ? meta.type() : null;
            fut.completeExceptionally(new ProcessingException("요청 취소됨", "CANCELLED", type, null));
            log.info("취소 완료 - 요청 ID: {}", requestId);
            return true;
        }
        if (removed) {
            log.info("큐에서 요청 제거 - 요청 ID: {}", requestId);
            return true;
        }
        log.warn("취소 실패(대상 없음) - 요청 ID: {}", requestId);
        return false;
    }

    @Override
    public int cancelBySession(@NonNull String sessionId) {
        return cancelInternal(sessionId, null, "SESSION_CLOSED");
    }

    @Override
    public int cancelBySessionAndUrl(@NonNull String sessionId, @NonNull String pageUrl) {
        return cancelInternal(sessionId, pageUrl, "PAGE_LEFT");
    }

    private int cancelInternal(String sessionId, String pageUrlOrNull, String code) {
        // 1) 인덱스에서 대상 requestId 집계
        List<Entry<String, ReqIndex>> toCancel = this.indexByReqId.entrySet()
                .stream()
                .filter(e -> sessionId.equals(e.getValue().sessionId())
                        && (pageUrlOrNull == null || pageUrlOrNull.equals(e.getValue().pageUrl())))
                .toList();

        // 2) 큐에서 제거 + 대기 Future 예외 완료(즉시 해제)
        int cancelled = 0;
        for (Map.Entry<String, ReqIndex> entry : toCancel) {
            String id = entry.getKey();
            ReqIndex meta = entry.getValue();

            boolean removedFromQ = removeFromQueuesById(id);
            CompletableFuture<ProcessingResult> fut = this.pending.remove(id);
            this.indexByReqId.remove(id);

            if (meta != null && (removedFromQ || fut != null)) {
                releasePermitByMeta(meta); // <- 반납
            }
            if (fut != null) {
                ProcessingRequest.RequestType type = (meta != null) ? meta.type() : null;
                fut.completeExceptionally(new ProcessingException("즉시 취소됨", "CANCELLED_" + code, type, null));
                cancelled++;
            }
        }

        if (cancelled > 0) {
            log.info("취소 완료 - sessionId={}, pageUrl={}, count={}", sessionId, pageUrlOrNull, cancelled);
        } else {
            log.debug("취소 대상 없음 - sessionId={}, pageUrl={}", sessionId, pageUrlOrNull);
        }
        return cancelled;
    }


    private boolean removeFromQueuesById(String requestId) {
        boolean a = imageQueue.removeIf(r -> r.getRequestId().equals(requestId));
        boolean b = textQueue.removeIf(r -> r.getRequestId().equals(requestId));
        if (a || b) log.info("Removed from queue - id={}", requestId);
        return a || b;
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
        if (request.getType() == ProcessingRequest.RequestType.IMAGE_ANALYSIS) {
            totalImageRequests.incrementAndGet();
        } else {
            totalTextRequests.incrementAndGet();
        }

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

    // 네이밍/예외 핸들러가 잡힌 스레드 팩토리
    static final class NamedThreadFactory implements ThreadFactory {
        private final String base;
        private final ThreadFactory df = Executors.defaultThreadFactory();
        private final AtomicLong idx = new AtomicLong(0);
        NamedThreadFactory(String base) { this.base = base; }

        @Override
        public @NonNull Thread newThread(@NonNull Runnable r) {
            Thread t = df.newThread(r);
            t.setName(base + "-" + idx.getAndIncrement());
            t.setUncaughtExceptionHandler((th, ex) ->
                    log.error("Uncaught in {}", th.getName(), ex)
            );
            t.setDaemon(false);
            return t;
        }
    }

    // 요청 메타(세션/페이지/타입) 보관
    private record ReqIndex(String sessionId, String pageUrl, ProcessingRequest.RequestType type) {
    }

    private final ConcurrentMap<String, ReqIndex> indexByReqId = new ConcurrentHashMap<>();

}