package backend.SSAFY_PTJ2.adapter.api.socketio;

import backend.SSAFY_PTJ2.application.MessageApplicationService;
import backend.SSAFY_PTJ2.domain.common.dto.MessageDto;
import com.corundumstudio.socketio.SocketIOServer;
import com.corundumstudio.socketio.listener.ConnectListener;
import com.corundumstudio.socketio.listener.DataListener;
import com.corundumstudio.socketio.listener.DisconnectListener;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import javax.annotation.PostConstruct;

/**
 * Socket.IO 메시지 핸들러
 * 익스텐션에서 들어오는 Socket.IO 이벤트를 처리
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MessageSocketHandler {

    private final SocketIOServer socketIOServer;
    private final MessageApplicationService messageApplicationService;

    /**
     * Socket.IO 서버 시작 및 이벤트 리스너 등록
     */
    @PostConstruct //의존성 주입이 끝난 직후(Bean 초기화 완료 후)
    public void startServer() {
        socketIOServer.addConnectListener(onConnected);
        socketIOServer.addDisconnectListener(onDisconnected);

        // 익스텐션에서 메시지 수신 이벤트
        socketIOServer.addEventListener("extension_message", MessageDto.class, onMessageReceived);

        // 텍스트 필터링 요청 이벤트
        socketIOServer.addEventListener("text_filter_request", MessageDto.class, onTextFilterRequest);

        // 이미지 필터링 요청 이벤트
        socketIOServer.addEventListener("image_filter_request", MessageDto.class, onImageFilterRequest);

        socketIOServer.start();
        log.info("Socket.IO 서버가 시작되었습니다. Port: {}", socketIOServer.getConfiguration().getPort());
    }

    /**
     * 클라이언트 연결 시 처리
     */
    private ConnectListener onConnected = client -> {
        log.info("클라이언트 연결: {}", client.getSessionId());

        // 연결 확인 메시지 전송
        client.sendEvent("connection_confirmed", "연결이 성공했습니다.");
    };

    /**
     * 클라이언트 연결 해제 시 처리
     */
    private DisconnectListener onDisconnected = client -> {
        log.info("클라이언트 연결 해제: {}", client.getSessionId());
    };

    /**
     * 일반 메시지 수신 처리
     */
    private DataListener<MessageDto> onMessageReceived = (client, data, ackSender) -> {
        log.info("메시지 수신: {} from {}", data, client.getSessionId());

        try {
            // 메시지 처리 로직 실행
            MessageDto response = messageApplicationService.processMessage(data);

            // 처리 결과를 클라이언트에게 전송
            client.sendEvent("message_processed", response);

        } catch (Exception e) {
            log.error("메시지 처리 중 오류 발생", e);
            client.sendEvent("error", "메시지 처리 중 오류가 발생했습니다: " + e.getMessage());
        }
    };

    /**
     * 텍스트 필터링 요청 처리
     */
    private DataListener<MessageDto> onTextFilterRequest = (client, data, ackSender) -> {
        log.info("텍스트 필터링 요청: {} from {}", data, client.getSessionId());

        try {
            // 텍스트 필터링 처리
            MessageDto response = messageApplicationService.processTextFilter(data);

            // 필터링 결과 전송
            client.sendEvent("text_filter_response", response);

        } catch (Exception e) {
            log.error("텍스트 필터링 처리 중 오류 발생", e);
            client.sendEvent("text_filter_error", "텍스트 필터링 중 오류가 발생했습니다: " + e.getMessage());
        }
    };

    /**
     * 이미지 필터링 요청 처리
     */
    private DataListener<MessageDto> onImageFilterRequest = (client, data, ackSender) -> {
        log.info("이미지 필터링 요청: {} from {}", data, client.getSessionId());

        try {
            // 이미지 필터링 처리
            MessageDto response = messageApplicationService.processImageFilter(data);

            // 필터링 결과 전송
            client.sendEvent("image_filter_response", response);

        } catch (Exception e) {
            log.error("이미지 필터링 처리 중 오류 발생", e);
            client.sendEvent("image_filter_error", "이미지 필터링 중 오류가 발생했습니다: " + e.getMessage());
        }
    };
}