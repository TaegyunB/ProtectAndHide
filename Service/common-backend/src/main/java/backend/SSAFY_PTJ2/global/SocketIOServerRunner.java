package backend.SSAFY_PTJ2.global;

import com.corundumstudio.socketio.SocketIOServer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/**
 * Socket.IO 서버 자동 시작 컴포넌트
 * 애플리케이션 시작 시 Socket.IO 서버를 자동으로 시작
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SocketIOServerRunner implements CommandLineRunner {

    private final SocketIOServer socketIOServer;

    /**
     * 애플리케이션 시작 시 Socket.IO 서버 시작
     */
    @Override
    public void run(String... args) throws Exception {
        log.info("Socket.IO 서버를 시작합니다...");

        // Socket.IO 서버는 MessageSocketHandler에서 시작되므로
        // 여기서는 서버 상태만 확인
        if (socketIOServer != null) {
            log.info("Socket.IO 서버 설정 완료");
            log.info("Host: {}", socketIOServer.getConfiguration().getHostname());
            log.info("Port: {}", socketIOServer.getConfiguration().getPort());
        }
    }
}