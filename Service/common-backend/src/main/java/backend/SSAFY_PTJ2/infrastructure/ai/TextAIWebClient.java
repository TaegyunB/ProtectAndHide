package backend.SSAFY_PTJ2.infrastructure.ai;

import backend.SSAFY_PTJ2.domain.common.dto.AnalysisResult;
import backend.SSAFY_PTJ2.domain.textfilter.converter.TextAnalysisConverter;
import backend.SSAFY_PTJ2.global.response.exception.AIException;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAIRequest;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAIResponse;
import backend.SSAFY_PTJ2.global.config.AIClientProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.util.retry.Retry;

import java.time.Duration;
import java.util.List;

@Component
@RequiredArgsConstructor
public class TextAIWebClient implements TextAIClient {

    private final WebClient textWebClient;   // WebClientConfig.textWebClient 빈 사용
    private final AIClientProperties props;
    private final TextAnalysisConverter converter;

    /**
     * 텍스트 AI 컨테이너와 페이지 필터링 통신
     *
     * 🔗 AI 컨테이너 엔드포인트: POST /filter_page
     * 📝 요청 형태: JSON (텍스트 요소들의 배열)
     * 📡 통신 설정: application.yml의 ai.text.base-url (기본: http://localhost:8001)
     * 🔄 재시도: 최대 3회, 200ms 간격, 30% 지터
     */
    @Override
    public AnalysisResult analyze(TextAIRequest request) {
        // 1️⃣ 재시도 정책 설정 - 네트워크 오류나 5xx 에러 시 재시도
        Retry retrySpec = Retry.fixedDelay(
                        props.getRetry().getMaxAttempts(),  // 기본 3회
                        Duration.ofMillis(props.getRetry().getBackoffMs()))  // 기본 200ms
                .jitter(props.getRetry().getJitter())  // 기본 30% 지터로 재시도 분산
                .filter(t -> t instanceof AIException.ServerException || t instanceof WebClientRequestException)
                .doBeforeRetry(rs -> System.out.println("[TEXT-RETRY] attempt=" + (rs.totalRetries()+1)));

        try {
            // 2️⃣ 실제 AI 컨테이너로 HTTP 요청 전송
            TextAIResponse response = textWebClient.post()
                    .uri("/filter_page")  // 🎯 AI 컨테이너의 텍스트 필터링 엔드포인트
                    .contentType(MediaType.APPLICATION_JSON)  // JSON 형태로 전송
                    .bodyValue(request)  // 🔑 TextAIRequest 객체를 JSON으로 직렬화하여 전송
                    .retrieve()
                    // 에러 응답 처리 - 4xx는 클라이언트 오류, 5xx는 서버 오류
                    .onStatus(s -> s.is4xxClientError(), r ->
                            r.bodyToMono(String.class).defaultIfEmpty("")
                                    .map(b -> new AIException.ClientException("TEXT 4xx: " + b)))
                    .onStatus(s -> s.is5xxServerError(), r ->
                            r.bodyToMono(String.class).defaultIfEmpty("")
                                    .map(b -> new AIException.ServerException("TEXT 5xx: " + b)))
                    .bodyToMono(TextAIResponse.class)  // 🔄 JSON 응답을 TextAIResponse로 변환
                    .retryWhen(retrySpec)  // 재시도 정책 적용
                    .onErrorMap(WebClientRequestException.class,
                            ex -> new AIException.TransportException("TEXT transport error", ex))
                    .block();  // 동기적으로 결과 대기

            // 3️⃣ 핵심: AI 응답을 표준 AnalysisResult로 변환하여 반환
            return convertToAnalysisResult(response, request);
        } catch (WebClientResponseException e) {
            // HTTP 응답 오류 처리
            if (e.getStatusCode().is4xxClientError()) throw new AIException.ClientException(e.getMessage(), e);
            if (e.getStatusCode().is5xxServerError()) throw new AIException.ServerException(e.getMessage(), e);
            throw e;
        } catch (WebClientRequestException e) {
            // 네트워크 연결 오류 처리
            throw new AIException.TransportException("TEXT transport error", e);
        }
    }

    @Override
    public boolean health() {
        try {
            textWebClient.get().uri("/health")
                    .retrieve()
                    .toBodilessEntity()
                    .block();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private AnalysisResult convertToAnalysisResult(TextAIResponse response, TextAIRequest request) {
        if (response == null || !response.isSuccess()) {
            return AnalysisResult.builder()
                    .success(false)
                    .analysisType("TEXT")
                    .textResults(List.of())
                    .processingStats(AnalysisResult.ProcessingStats.builder()
                            .totalRequested(request.getTextElements() != null ? request.getTextElements().size() : 0)
                            .successfullyProcessed(0)
                            .failed(request.getTextElements() != null ? request.getTextElements().size() : 0)
                            .hatefulCount(0)
                            .build())
                    .build();
        }

        // Converter를 사용해 TextAIResponse -> ElementSpanResult 변환
        var convertedResults = converter.convert(response);

        // ElementSpanResult -> AnalysisResult.TextAnalysisItem 변환
        var textResults = convertedResults.stream()
                .map(result -> AnalysisResult.TextAnalysisItem.builder()
                        .elementId(result.elementId())
                        .hatefulRanges(result.spans().stream()
                                .map(span -> AnalysisResult.TextRange.builder()
                                        .startIndex(span.start())
                                        .endIndex(span.end())
                                        .category(span.labels().isEmpty() ? "CLEAN" :
                                                span.labels().get(0).name())
                                        .score(span.confidence().values().stream()
                                                .mapToDouble(Double::doubleValue)
                                                .max().orElse(0.0))
                                        .build())
                                .toList())
                        .build())
                .toList();

        // 통계 계산
        int totalRequested = request.getTextElements() != null ? request.getTextElements().size() : 0;
        int successfullyProcessed = convertedResults.size();
        int hatefulCount = (int) textResults.stream()
                .filter(item -> !item.getHatefulRanges().isEmpty())
                .count();

        return AnalysisResult.builder()
                .success(true)
                .analysisType("TEXT")
                .textResults(textResults)
                .processingStats(AnalysisResult.ProcessingStats.builder()
                        .totalRequested(totalRequested)
                        .successfullyProcessed(successfullyProcessed)
                        .failed(totalRequested - successfullyProcessed)
                        .hatefulCount(hatefulCount)
                        .build())
                .build();
    }
}
