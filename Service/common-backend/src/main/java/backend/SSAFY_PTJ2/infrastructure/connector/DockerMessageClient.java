package backend.SSAFY_PTJ2.infrastructure.connector;

import backend.SSAFY_PTJ2.domain.common.dto.MessageDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

/**
 * Docker 컨테이너(FastAPI)와의 HTTP 통신 클라이언트
 * 외부 컨테이너로 메시지 전송 및 응답 처리
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DockerMessageClient {

    private final RestTemplate restTemplate;

    @Value("${docker.fastapi.base-url:http://localhost:8000}")
    private String fastapiBaseUrl;

    /**
     * 텍스트 필터링을 위해 FastAPI 컨테이너로 요청 전송
     * @param messageDto 필터링할 텍스트 데이터
     * @return 필터링 결과
     */
    public MessageDto sendTextFilterRequest(MessageDto messageDto) {
        String url = fastapiBaseUrl + "/api/text/filter";

        try {
            log.info("텍스트 필터링 요청 전송: {} to {}", messageDto, url);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);

            HttpEntity<MessageDto> requestEntity = new HttpEntity<>(messageDto, headers);

            ResponseEntity<MessageDto> response = restTemplate.exchange(
                url,
                HttpMethod.POST,
                requestEntity,
                MessageDto.class
            );

            log.info("텍스트 필터링 응답 수신: {}", response.getBody());
            return response.getBody();

        } catch (Exception e) {
            log.error("텍스트 필터링 요청 실패: {}", e.getMessage(), e);
            throw new RuntimeException("FastAPI 텍스트 필터링 요청 실패", e);
        }
    }

    /**
     * 이미지 필터링을 위해 FastAPI 컨테이너로 요청 전송
     * @param messageDto 필터링할 이미지 데이터
     * @return 필터링 결과
     */
    public MessageDto sendImageFilterRequest(MessageDto messageDto) {
        String url = fastapiBaseUrl + "/api/image/filter";

        try {
            log.info("이미지 필터링 요청 전송: {} to {}", messageDto, url);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);

            HttpEntity<MessageDto> requestEntity = new HttpEntity<>(messageDto, headers);

            ResponseEntity<MessageDto> response = restTemplate.exchange(
                url,
                HttpMethod.POST,
                requestEntity,
                MessageDto.class
            );

            log.info("이미지 필터링 응답 수신: {}", response.getBody());
            return response.getBody();

        } catch (Exception e) {
            log.error("이미지 필터링 요청 실패: {}", e.getMessage(), e);
            throw new RuntimeException("FastAPI 이미지 필터링 요청 실패", e);
        }
    }

    /**
     * 일반 메시지 처리를 위해 FastAPI 컨테이너로 요청 전송
     * @param messageDto 처리할 메시지 데이터
     * @return 처리 결과
     */
    public MessageDto sendMessageProcessRequest(MessageDto messageDto) {
        String url = fastapiBaseUrl + "/api/message/process";

        try {
            log.info("메시지 처리 요청 전송: {} to {}", messageDto, url);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);

            HttpEntity<MessageDto> requestEntity = new HttpEntity<>(messageDto, headers);

            ResponseEntity<MessageDto> response = restTemplate.exchange(
                url,
                HttpMethod.POST,
                requestEntity,
                MessageDto.class
            );

            log.info("메시지 처리 응답 수신: {}", response.getBody());
            return response.getBody();

        } catch (Exception e) {
            log.error("메시지 처리 요청 실패: {}", e.getMessage(), e);
            throw new RuntimeException("FastAPI 메시지 처리 요청 실패", e);
        }
    }

    /**
     * Docker 컨테이너 상태 확인
     * @return 컨테이너 상태 정보
     */
    public String checkContainerHealth() {
        String url = fastapiBaseUrl + "/health";

        try {
            log.info("컨테이너 상태 확인: {}", url);

            ResponseEntity<String> response = restTemplate.getForEntity(url, String.class);

            log.info("컨테이너 상태: {}", response.getBody());
            return response.getBody();

        } catch (Exception e) {
            log.error("컨테이너 상태 확인 실패: {}", e.getMessage(), e);
            return "UNHEALTHY: " + e.getMessage();
        }
    }
}