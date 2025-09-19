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

@Slf4j
@Component
@RequiredArgsConstructor
public class MessageSocketHandler {

    private final SocketIOServer socketIOServer;
    private final MessageApplicationService messageApplicationService;

    @PostConstruct
    public void startServer() {
        // 연결 리스너
        ConnectListener onConnected = client -> {
            log.info("클라이언트 연결: {}", client.getSessionId());
            client.sendEvent("connection_confirmed", "연결이 성공했습니다.");
        };

        // 연결 해제 리스너
        DisconnectListener onDisconnected = client -> {
            log.info("클라이언트 연결 해제: {}", client.getSessionId());
        };

        // 일반 메시지 수신 리스너
        DataListener<MessageDto> onMessageReceived = (client, data, ackSender) -> {
            log.info("메시지 수신: {} from {}", data, client.getSessionId());
            try {
                MessageDto response = messageApplicationService.processMessage(data);
                client.sendEvent("message_processed", response);
            } catch (Exception e) {
                log.error("메시지 처리 중 오류 발생", e);
                client.sendEvent("error", "메시지 처리 중 오류가 발생했습니다: " + e.getMessage());
            }
        };

        // 텍스트 필터링 요청 리스너
        DataListener<MessageDto> onTextFilterRequest = (client, data, ackSender) -> {
            log.info("텍스트 필터링 요청: {} from {}", data, client.getSessionId());
            try {
                MessageDto response = messageApplicationService.processTextFilter(data);
                client.sendEvent("text_filter_response", response);
            } catch (Exception e) {
                log.error("텍스트 필터링 처리 중 오류 발생", e);
                client.sendEvent("text_filter_error", "텍스트 필터링 중 오류가 발생했습니다: " + e.getMessage());
            }
        };

        // 이미지 필터링 요청 리스너
        DataListener<MessageDto> onImageFilterRequest = (client, data, ackSender) -> {
            log.info("이미지 필터링 요청: {} from {}", data, client.getSessionId());
            try {
                MessageDto response = messageApplicationService.processImageFilter(data);
                client.sendEvent("image_filter_response", response);
            } catch (Exception e) {
                log.error("이미지 필터링 처리 중 오류 발생", e);
                client.sendEvent("image_filter_error", "이미지 필터링 중 오류가 발생했습니다: " + e.getMessage());
            }
        };

        // 리스너 등록
        socketIOServer.addConnectListener(onConnected);
        socketIOServer.addDisconnectListener(onDisconnected);
        socketIOServer.addEventListener("extension_message", MessageDto.class, onMessageReceived);
        socketIOServer.addEventListener("text_filter_request", MessageDto.class, onTextFilterRequest);
        socketIOServer.addEventListener("image_filter_request", MessageDto.class, onImageFilterRequest);

        socketIOServer.start();
        log.info("Socket.IO 서버가 시작되었습니다. Port: {}", socketIOServer.getConfiguration().getPort());
    }
}
