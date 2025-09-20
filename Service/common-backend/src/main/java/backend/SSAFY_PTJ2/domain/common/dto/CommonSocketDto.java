package backend.SSAFY_PTJ2.domain.common.dto;

import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

import java.time.LocalDateTime;

/**
 * Socket.IO 이벤트의 공통 DTO
 * 모든 소켓 이벤트 DTO가 상속받는 기본 클래스
 */
@Data
@SuperBuilder
@NoArgsConstructor
public abstract class CommonSocketDto {

    /**
     * 메시지 생성 시간
     */
    private LocalDateTime timestamp;

    /**
     * 송신자 정보
     */
    private String senderId;

    /**
     * 처리 상태
     */
    private ProcessStatus status;

    /**
     * 에러 메시지 (처리 실패 시)
     */
    private String errorMessage;

    /**
     * 처리 상태 열거형
     */
    public enum ProcessStatus {
        PENDING,    // 대기 중
        PROCESSING, // 처리 중
        COMPLETED,  // 처리 완료
        FAILED      // 처리 실패
    }
}