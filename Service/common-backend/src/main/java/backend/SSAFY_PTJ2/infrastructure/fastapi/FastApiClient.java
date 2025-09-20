package backend.SSAFY_PTJ2.infrastructure.fastapi;

import backend.SSAFY_PTJ2.infrastructure.fastapi.dto.TextAnalysisRawResult;
import backend.SSAFY_PTJ2.infrastructure.fastapi.dto.ImageAnalysisRawResult;
import backend.SSAFY_PTJ2.infrastructure.redis.RedisQueueService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * FastAPI 분석 서비스 HTTP 클라이언트
 *
 * 책임:
 * 1. Spring에서 FastAPI 서비스로 HTTP 요청 전송
 * 2. 배치 단위 텍스트/이미지 분석 요청 처리
 * 3. 타임아웃, 재시도, 에러 처리
 * 4. FastAPI 서비스 로드 밸런싱 지원
 *
 * TODO: FastAPI 팀과 협의하여 실제 API 엔드포인트 및 스키마 확정 필요
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class FastApiClient {

    private final RestTemplate restTemplate;

    // ========================================
    // 설정 값들 (application.yml에서 주입)
    // ========================================

    @Value("${fastapi.text.base-url:http://localhost:8000}")
    private String textAnalysisBaseUrl;

    @Value("${fastapi.image.base-url:http://localhost:8001}")
    private String imageAnalysisBaseUrl;

    @Value("${fastapi.timeout.connection:5000}")
    private int connectionTimeoutMs;

    @Value("${fastapi.timeout.read:30000}")
    private int readTimeoutMs;

    @Value("${fastapi.retry.max-attempts:3}")
    private int maxRetryAttempts;

    @Value("${fastapi.retry.delay-ms:1000}")
    private long retryDelayMs;

    // ========================================
    // 텍스트 분석 API 호출
    // ========================================

    /**
     * 텍스트 배치 분석 요청
     *
     * @param batch 분석할 텍스트 배치 (최대 5개)
     * @return FastAPI 원시 분석 결과 리스트
     * @throws RuntimeException FastAPI 호출 실패 시
     */
    public List<TextAnalysisRawResult> analyzeTextBatch(List<RedisQueueService.TextBatchItem> batch) {
        log.info("텍스트 배치 분석 요청 시작: {} 개 작업", batch.size());

        if (batch.isEmpty()) {
            log.warn("빈 배치로 텍스트 분석 요청됨");
            return new ArrayList<>();
        }

        try {
            // 1. 요청 페이로드 생성
            List<Map<String, Object>> requestPayload = createTextBatchPayload(batch);

            // 2. HTTP 요청 실행 (재시도 포함)
            List<TextAnalysisRawResult> results = executeTextAnalysisRequest(requestPayload);

            // 3. 응답 검증
            validateTextAnalysisResponse(batch, results);

            log.info("텍스트 배치 분석 완료: {} 개 결과 수신", results.size());
            return results;

        } catch (Exception e) {
            log.error("텍스트 배치 분석 실패: batch size={}", batch.size(), e);
            throw new RuntimeException("FastAPI 텍스트 분석 서비스 호출 실패", e);
        }
    }

    /**
     * 텍스트 분석 요청 페이로드 생성
     */
    private List<Map<String, Object>> createTextBatchPayload(List<RedisQueueService.TextBatchItem> batch) {
        List<Map<String, Object>> payload = new ArrayList<>();

        for (RedisQueueService.TextBatchItem item : batch) {
            Map<String, Object> requestItem = Map.of(
                "jobId", item.getJobId(),
                "content", item.getRequest().getContent(),
                "analysisType", item.getRequest().getAnalysisType() != null ?
                    item.getRequest().getAnalysisType().toString() : "ALL",
                "language", item.getRequest().getLanguage() != null ?
                    item.getRequest().getLanguage() : "ko",
                "options", item.getRequest().getOptions() != null ?
                    item.getRequest().getOptions() : Map.of()
            );
            payload.add(requestItem);
        }

        return payload;
    }

    /**
     * 실제 HTTP 요청 실행 (재시도 로직 포함)
     */
    private List<TextAnalysisRawResult> executeTextAnalysisRequest(List<Map<String, Object>> payload) {
        String url = textAnalysisBaseUrl + "/api/text/analyze/batch";

        for (int attempt = 1; attempt <= maxRetryAttempts; attempt++) {
            try {
                log.debug("텍스트 분석 API 호출 시도 {}/{}: {}", attempt, maxRetryAttempts, url);

                // HTTP 헤더 설정
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                headers.set("User-Agent", "Common-Backend/1.0");

                HttpEntity<List<Map<String, Object>>> requestEntity = new HttpEntity<>(payload, headers);

                // HTTP POST 요청 실행
                long startTime = System.currentTimeMillis();
                ResponseEntity<List<TextAnalysisRawResult>> response = restTemplate.exchange(
                    url,
                    HttpMethod.POST,
                    requestEntity,
                    new ParameterizedTypeReference<List<TextAnalysisRawResult>>() {}
                );
                long endTime = System.currentTimeMillis();

                // 성공 응답 처리
                if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                    log.info("텍스트 분석 API 호출 성공: 응답시간={}ms, 결과수={}",
                        endTime - startTime, response.getBody().size());
                    return response.getBody();
                } else {
                    throw new RestClientException("Unexpected response: " + response.getStatusCode());
                }

            } catch (ResourceAccessException e) {
                // 타임아웃 또는 연결 오류
                log.warn("텍스트 분석 API 호출 실패 (시도 {}/{}): {}", attempt, maxRetryAttempts, e.getMessage());

                if (attempt == maxRetryAttempts) {
                    throw new RuntimeException("FastAPI 서비스 연결 실패 - 최대 재시도 횟수 초과", e);
                }

                // 재시도 대기
                try {
                    TimeUnit.MILLISECONDS.sleep(retryDelayMs * attempt); // 지수 백오프
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw new RuntimeException("재시도 대기 중 인터럽트 발생", ie);
                }

            } catch (RestClientException e) {
                // HTTP 에러 (4xx, 5xx)
                log.error("텍스트 분석 API 호출 HTTP 에러 (시도 {}/{}): {}", attempt, maxRetryAttempts, e.getMessage());

                if (attempt == maxRetryAttempts) {
                    throw new RuntimeException("FastAPI 서비스 HTTP 에러", e);
                }

                // 잠시 대기 후 재시도
                try {
                    TimeUnit.MILLISECONDS.sleep(retryDelayMs);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw new RuntimeException("재시도 대기 중 인터럽트 발생", ie);
                }
            }
        }

        throw new RuntimeException("텍스트 분석 API 호출 최종 실패");
    }

    /**
     * 텍스트 분석 응답 검증
     */
    private void validateTextAnalysisResponse(List<RedisQueueService.TextBatchItem> batch,
                                              List<TextAnalysisRawResult> results) {
        if (results.size() != batch.size()) {
            throw new RuntimeException(
                String.format("요청과 응답 개수 불일치: 요청=%d, 응답=%d", batch.size(), results.size())
            );
        }

        // TODO: 각 결과의 jobId가 요청과 일치하는지 확인
        // TODO: 필수 필드가 모두 포함되어 있는지 확인
    }

    // ========================================
    // 이미지 분석 API 호출
    // ========================================

    /**
     * 이미지 배치 분석 요청
     *
     * @param batch 분석할 이미지 배치 (최대 5개)
     * @return FastAPI 원시 분석 결과 리스트
     * @throws RuntimeException FastAPI 호출 실패 시
     */
    public List<ImageAnalysisRawResult> analyzeImageBatch(List<RedisQueueService.ImageBatchItem> batch) {
        log.info("이미지 배치 분석 요청 시작: {} 개 작업", batch.size());

        if (batch.isEmpty()) {
            log.warn("빈 배치로 이미지 분석 요청됨");
            return new ArrayList<>();
        }

        try {
            // 1. 요청 페이로드 생성
            List<Map<String, Object>> requestPayload = createImageBatchPayload(batch);

            // 2. HTTP 요청 실행 (재시도 포함)
            List<ImageAnalysisRawResult> results = executeImageAnalysisRequest(requestPayload);

            // 3. 응답 검증
            validateImageAnalysisResponse(batch, results);

            log.info("이미지 배치 분석 완료: {} 개 결과 수신", results.size());
            return results;

        } catch (Exception e) {
            log.error("이미지 배치 분석 실패: batch size={}", batch.size(), e);
            throw new RuntimeException("FastAPI 이미지 분석 서비스 호출 실패", e);
        }
    }

    /**
     * 이미지 분석 요청 페이로드 생성
     */
    private List<Map<String, Object>> createImageBatchPayload(List<RedisQueueService.ImageBatchItem> batch) {
        List<Map<String, Object>> payload = new ArrayList<>();

        for (RedisQueueService.ImageBatchItem item : batch) {
            // 바이너리 이미지 데이터를 Base64로 인코딩 (FastAPI 전송을 위해)
            String base64ImageData = java.util.Base64.getEncoder().encodeToString(item.getRequest().getImageData());

            Map<String, Object> requestItem = Map.of(
                "jobId", item.getJobId(),
                "elementId", item.getRequest().getElementId() != null ?
                    item.getRequest().getElementId() : "unknown",
                "imageData", base64ImageData, // Base64 인코딩된 데이터
                "mimeType", item.getRequest().getMimeType() != null ?
                    item.getRequest().getMimeType() : "image/png",
                "size", item.getRequest().getSize(),
                "pageUrl", item.getRequest().getPageUrl() != null ?
                    item.getRequest().getPageUrl() : "",
                "imageMetadata", item.getRequest().getImageMetadata() != null ?
                    item.getRequest().getImageMetadata() : Map.of(),
                "filterType", item.getRequest().getFilterType() != null ?
                    item.getRequest().getFilterType().toString() : "ALL",
                "filterLevel", item.getRequest().getFilterLevel() != null ?
                    item.getRequest().getFilterLevel().toString() : "MEDIUM",
                "options", item.getRequest().getFilterOptions() != null ?
                    item.getRequest().getFilterOptions() : Map.of()
            );
            payload.add(requestItem);
        }

        return payload;
    }

    /**
     * 실제 이미지 분석 HTTP 요청 실행 (재시도 로직 포함)
     */
    private List<ImageAnalysisRawResult> executeImageAnalysisRequest(List<Map<String, Object>> payload) {
        String url = imageAnalysisBaseUrl + "/api/image/analyze/batch";

        for (int attempt = 1; attempt <= maxRetryAttempts; attempt++) {
            try {
                log.debug("이미지 분석 API 호출 시도 {}/{}: {}", attempt, maxRetryAttempts, url);

                // HTTP 헤더 설정
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                headers.set("User-Agent", "Common-Backend/1.0");

                HttpEntity<List<Map<String, Object>>> requestEntity = new HttpEntity<>(payload, headers);

                // HTTP POST 요청 실행
                long startTime = System.currentTimeMillis();
                ResponseEntity<List<ImageAnalysisRawResult>> response = restTemplate.exchange(
                    url,
                    HttpMethod.POST,
                    requestEntity,
                    new ParameterizedTypeReference<List<ImageAnalysisRawResult>>() {}
                );
                long endTime = System.currentTimeMillis();

                // 성공 응답 처리
                if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                    log.info("이미지 분석 API 호출 성공: 응답시간={}ms, 결과수={}",
                        endTime - startTime, response.getBody().size());
                    return response.getBody();
                } else {
                    throw new RestClientException("Unexpected response: " + response.getStatusCode());
                }

            } catch (ResourceAccessException e) {
                // 타임아웃 또는 연결 오류
                log.warn("이미지 분석 API 호출 실패 (시도 {}/{}): {}", attempt, maxRetryAttempts, e.getMessage());

                if (attempt == maxRetryAttempts) {
                    throw new RuntimeException("FastAPI 서비스 연결 실패 - 최대 재시도 횟수 초과", e);
                }

                // 재시도 대기 (이미지는 더 오래 걸릴 수 있으므로 더 긴 대기)
                try {
                    TimeUnit.MILLISECONDS.sleep(retryDelayMs * attempt * 2); // 지수 백오프 (이미지는 2배)
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw new RuntimeException("재시도 대기 중 인터럽트 발생", ie);
                }

            } catch (RestClientException e) {
                // HTTP 에러 (4xx, 5xx)
                log.error("이미지 분석 API 호출 HTTP 에러 (시도 {}/{}): {}", attempt, maxRetryAttempts, e.getMessage());

                if (attempt == maxRetryAttempts) {
                    throw new RuntimeException("FastAPI 서비스 HTTP 에러", e);
                }

                // 잠시 대기 후 재시도
                try {
                    TimeUnit.MILLISECONDS.sleep(retryDelayMs);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw new RuntimeException("재시도 대기 중 인터럽트 발생", ie);
                }
            }
        }

        throw new RuntimeException("이미지 분석 API 호출 최종 실패");
    }

    /**
     * 이미지 분석 응답 검증
     */
    private void validateImageAnalysisResponse(List<RedisQueueService.ImageBatchItem> batch,
                                               List<ImageAnalysisRawResult> results) {
        if (results.size() != batch.size()) {
            throw new RuntimeException(
                String.format("요청과 응답 개수 불일치: 요청=%d, 응답=%d", batch.size(), results.size())
            );
        }

        // TODO: 각 결과의 jobId가 요청과 일치하는지 확인
        // TODO: 필수 필드가 모두 포함되어 있는지 확인
        // TODO: 이미지 데이터 유효성 검증
    }

    // ========================================
    // 헬스체크 및 모니터링
    // ========================================

    /**
     * FastAPI 서비스 연결 상태 확인
     */
    public boolean isTextServiceHealthy() {
        try {
            String healthUrl = textAnalysisBaseUrl + "/health";
            ResponseEntity<String> response = restTemplate.getForEntity(healthUrl, String.class);
            return response.getStatusCode().is2xxSuccessful();
        } catch (Exception e) {
            log.warn("텍스트 분석 서비스 헬스체크 실패: {}", e.getMessage());
            return false;
        }
    }

    public boolean isImageServiceHealthy() {
        try {
            String healthUrl = imageAnalysisBaseUrl + "/health";
            ResponseEntity<String> response = restTemplate.getForEntity(healthUrl, String.class);
            return response.getStatusCode().is2xxSuccessful();
        } catch (Exception e) {
            log.warn("이미지 분석 서비스 헬스체크 실패: {}", e.getMessage());
            return false;
        }
    }
}