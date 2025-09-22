package backend.SSAFY_PTJ2.infrastructure.ai;

import backend.SSAFY_PTJ2.domain.common.dto.AnalysisResult;
import backend.SSAFY_PTJ2.domain.common.dto.ImageProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.service.AIAnalysisClient;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.LocalDateTime;
import java.util.Map;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 이미지 AI 클라이언트 테스트 - 개발자 B 담당
 *
 * WireMock을 사용한 HTTP 통신 테스트
 * 개발자 B는 이 기본 구조를 참고하여 더 많은 테스트 케이스를 추가하세요.
 */
@SpringBootTest
class ImageAIClientTest {

    private WireMockServer wireMockServer;
    private AIAnalysisClient imageAIClient;

    @BeforeEach
    void setUp() {
        // WireMock 서버 시작 (AI 컨테이너 Mock)
        wireMockServer = new WireMockServer(8089);
        wireMockServer.start();
        WireMock.configureFor("localhost", 8089);

        // TODO: 개발자 B가 실제 ImageAIClient 생성
        // AI 컨테이너 URL을 localhost:8089로 설정
        imageAIClient = new ImageAIClient(/* Mock 서버 URL 설정 */);
    }

    @AfterEach
    void tearDown() {
        if (wireMockServer != null) {
            wireMockServer.stop();
        }
    }

    @Test
    void 이미지_분석_성공_테스트() throws Exception {
        // Given
        ProcessingRequest request = createImageAnalysisRequest();

        // AI 컨테이너 Mock 응답 설정
        stubFor(post(urlEqualTo("/api/image/analyze"))
                .willReturn(aResponse()
                        .withStatus(200)
                        .withHeader("Content-Type", "application/json")
                        .withBody(createSuccessResponseJson())));

        // When
        AnalysisResult result = imageAIClient.analyze(request);

        // Then
        assertThat(result.isSuccess()).isTrue();
        assertThat(result.isHateful()).isFalse();
        assertThat(result.getConfidenceScore()).isGreaterThan(0.0);

        // Mock 서버 호출 검증
        verify(postRequestedFor(urlEqualTo("/api/image/analyze"))
                .withHeader("Content-Type", containing("application/json")));
    }

    @Test
    void 이미지_분석_혐오_컨텐츠_감지_테스트() throws Exception {
        // Given
        ProcessingRequest request = createImageAnalysisRequest();

        // 혐오 컨텐츠 감지 Mock 응답
        stubFor(post(urlEqualTo("/api/image/analyze"))
                .willReturn(aResponse()
                        .withStatus(200)
                        .withHeader("Content-Type", "application/json")
                        .withBody(createHatefulResponseJson())));

        // When
        AnalysisResult result = imageAIClient.analyze(request);

        // Then
        assertThat(result.isSuccess()).isTrue();
        assertThat(result.isHateful()).isTrue();
        assertThat(result.getDetectedCategories()).isNotEmpty();
        assertThat(result.getHatefulRegions()).isNotEmpty();
    }

    @Test
    void AI_컨테이너_연결_실패_테스트() {
        // Given
        ProcessingRequest request = createImageAnalysisRequest();

        // 연결 실패 Mock 설정
        stubFor(post(urlEqualTo("/api/image/analyze"))
                .willReturn(aResponse()
                        .withStatus(500)
                        .withBody("Internal Server Error")));

        // When & Then
        assertThatThrownBy(() -> imageAIClient.analyze(request))
                .isInstanceOf(AIAnalysisClient.AIAnalysisException.class)
                .hasMessageContaining("이미지 분석 중 오류");
    }

    @Test
    void 헬스체크_성공_테스트() {
        // Given
        stubFor(get(urlEqualTo("/health"))
                .willReturn(aResponse()
                        .withStatus(200)
                        .withBody("{\"status\":\"UP\"}")));

        // When
        boolean isHealthy = imageAIClient.isHealthy();

        // Then
        assertThat(isHealthy).isTrue();
    }

    @Test
    void 클라이언트_정보_조회_테스트() {
        // When
        AIAnalysisClient.ClientInfo clientInfo = imageAIClient.getClientInfo();

        // Then
        assertThat(clientInfo.clientType()).isEqualTo("IMAGE_AI");
        assertThat(clientInfo.baseUrl()).isNotEmpty();
        assertThat(clientInfo.timeoutMs()).isGreaterThan(0);
    }

    // TODO: 개발자 B가 추가할 테스트 케이스들:
    // - 타임아웃 테스트
    // - 재시도 로직 테스트
    // - 대용량 이미지 처리 테스트
    // - 잘못된 이미지 형식 테스트
    // - 동시 요청 처리 테스트

    /**
     * 테스트용 이미지 분석 요청 생성
     */
    private ImageProcessingRequest createImageAnalysisRequest() {
        return ImageProcessingRequest.builder()
                .requestId("test-image-001")
                .priority(ProcessingRequest.Priority.NORMAL)
                .timestamp(LocalDateTime.now())
                .sessionId("test-session")
                .elementId("img_test_001")
                .pageUrl("https://example.com/test-page")
                .imageData("test_image_data".getBytes())
                .mimeType("image/jpeg")
                .fileName("test_image.jpg")
                .size(1024L)
                .imageMetadata(Map.of(
                    "width", 800,
                    "height", 600,
                    "alt", "test image",
                    "src", "https://example.com/image.jpg"
                ))
                .build();
    }

    /**
     * 성공 응답 JSON 생성
     */
    private String createSuccessResponseJson() {
        return """
            {
                "success": true,
                "isHateful": false,
                "confidenceScore": 0.95,
                "detectedCategories": [],
                "hatefulRegions": []
            }
            """;
    }

    /**
     * 혐오 컨텐츠 감지 응답 JSON 생성
     */
    private String createHatefulResponseJson() {
        return """
            {
                "success": true,
                "isHateful": true,
                "confidenceScore": 0.87,
                "detectedCategories": ["violence", "hate_symbol"],
                "hatefulRegions": [
                    {
                        "x": 100,
                        "y": 150,
                        "width": 200,
                        "height": 100,
                        "category": "violence",
                        "score": 0.9
                    }
                ]
            }
            """;
    }
}