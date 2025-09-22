package backend.SSAFY_PTJ2.application;

import backend.SSAFY_PTJ2.application.usecase.PostProcessingUseCase;
import backend.SSAFY_PTJ2.application.usecase.PreProcessingUseCase;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingResult;
import backend.SSAFY_PTJ2.domain.common.service.ProcessingScheduler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Optional;

/**
 * 전체 처리 플로우 오케스트레이터 - 개발자 D 담당
 *
 * Socket.IO 핸들러에서 호출되는 메인 엔트리 포인트입니다.
 * 모든 처리 단계를 조율하고 최종 결과를 반환합니다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ProcessingOrchestrator {

    private final PreProcessingUseCase preProcessingUseCase;
    private final PostProcessingUseCase postProcessingUseCase;
    private final ProcessingScheduler processingScheduler;

    /**
     * 동기 처리 메인 플로우
     * Socket.IO 핸들러에서 호출되는 동기 처리 메서드입니다.
     *
     * @param request 처리 요청
     * @return 최종 처리 결과
     */
    public ProcessingResult processSync(ProcessingRequest request) {
        long startTime = System.currentTimeMillis();

        try {
            log.info("동기 처리 시작 - 요청 ID: {}, 타입: {}, 우선순위: {}",
                request.getRequestId(), request.getType(), request.getPriority());

            // 1단계: 처리 전 작업 (캐시 조회)
            Optional<ProcessingResult> cachedResult = preProcessingUseCase.executePreProcessing(request);
            if (cachedResult.isPresent()) {
                log.info("캐시 히트 - 요청 ID: {}", request.getRequestId());
                return cachedResult.get();
            }

            // 2단계: 요청 타입에 따른 분기 처리
            ProcessingResult result = switch (request.getType()) {
                case IMAGE_ANALYSIS -> processImageRequest(request);
                case TEXT_ANALYSIS -> processTextRequest(request);
            };

            long processingTime = System.currentTimeMillis() - startTime;
            log.info("동기 처리 완료 - 요청 ID: {}, 소요시간: {}ms",
                request.getRequestId(), processingTime);

            return result;

        } catch (ProcessingScheduler.ProcessingException e) {
            log.error("처리 중 오류 발생 - 요청 ID: {}, 오류: {}",
                request.getRequestId(), e.getMessage(), e);
            return createErrorResult(request, e);
        } catch (Exception e) {
            log.error("예상치 못한 오류 발생 - 요청 ID: {}",
                request.getRequestId(), e);
            return createErrorResult(request, e);
        }
    }

    /**
     * 에러 결과 생성
     * 처리 중 발생한 예외를 ProcessingResult로 변환합니다.
     *
     * @param request 원본 요청
     * @param exception 발생한 예외
     * @return 에러 정보가 포함된 처리 결과
     */
    private ProcessingResult createErrorResult(ProcessingRequest request, Exception exception) {
        // TODO: 개발자 D가 구체적인 에러 결과 생성 로직 구현
        return ProcessingResult.builder()
            .requestId(request.getRequestId())
            .success(false)
            .errorInfo(ProcessingResult.ErrorInfo.builder()
                .errorCode("PROCESSING_ERROR")
                .errorMessage(exception.getMessage())
                .category("시스템 오류")
                .build())
            .processingTimeMs(0L)
            .fromCache(false)
            .build();
    }

    /**
     * 이미지 요청 처리
     * TODO: 개발자 D 구현
     */
    private ProcessingResult processImageRequest(ProcessingRequest request) throws ProcessingScheduler.ProcessingException {
        // TODO: 개발자 D가 이미지 특화 처리 로직 구현
        // 1. 이미지 배치 데이터 검증
        // 2. 스케줄러를 통한 이미지 AI 분석
        // 3. 후처리 (캐시 저장, 개인설정 적용)

        log.debug("이미지 요청 처리 시작 - 요청 ID: {}", request.getRequestId());
        return processingScheduler.scheduleAndProcess(request);
    }

    /**
     * 텍스트 요청 처리
     * TODO: 개발자 D 구현
     */
    private ProcessingResult processTextRequest(ProcessingRequest request) throws ProcessingScheduler.ProcessingException {
        // TODO: 개발자 D가 텍스트 특화 처리 로직 구현
        // 1. 텍스트 배치 데이터 검증
        // 2. 스케줄러를 통한 텍스트 AI 분석
        // 3. 후처리 (캐시 저장, 개인설정 적용)

        log.debug("텍스트 요청 처리 시작 - 요청 ID: {}", request.getRequestId());
        return processingScheduler.scheduleAndProcess(request);
    }

    /**
     * 처리 상태 확인
     * 전체 시스템의 상태를 확인합니다.
     *
     * @return 시스템 상태 (true: 정상, false: 비정상)
     */
    public boolean isSystemHealthy() {
        // TODO: 개발자 D가 전체 시스템 헬스체크 로직 구현
        return processingScheduler.isHealthy();
    }
}