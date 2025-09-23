package backend.SSAFY_PTJ2.infrastructure.ai;

import backend.SSAFY_PTJ2.global.config.AIClientProperties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.reactive.function.client.WebClient;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * HTTP 클라이언트 설정이 제대로 올라왔는지 스모크 테스트
 */
@SpringBootTest
class WebClientConfigTest {

    @Autowired
    private WebClient imageWebClient;

    @Autowired
    private WebClient textWebClient;

    @Autowired
    private AIClientProperties props;

    /**
     * application.yml의 ai: 설정이 AiClientProperties에 정확히 바인딩되는지 확인
     */
    @Test
    void testPropertiesBinding() {
        assertThat(props.getImage().getBaseUrl()).isEqualTo("http://localhost:8002");
        assertThat(props.getText().getBaseUrl()).isEqualTo("http://localhost:8001");
        assertThat(props.getTimeoutMs().getConnect()).isEqualTo(1500);
    }

    /**
     * 스프링 컨텍스트가 WebClientConfig를 읽고 imageWebClient, textWebClient 빈을 생성했는지 확인
     */
    @Test
    void testWebClientBeanCreated() {
        assertThat(imageWebClient).isNotNull();
        assertThat(textWebClient).isNotNull();
    }
}
