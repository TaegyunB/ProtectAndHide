package backend.SSAFY_PTJ2.adapter.api.dto;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * Socket.IO settings-updated 이벤트에서 전송하는 설정 저장 완료 확인 응답 DTO
 */
@Data
public class SettingsUpdatedDto {

    /**
     * 저장 상태 ("saved")
     */
    private String status;

    /**
     * 서버에서 부여한 설정 식별자
     */
    private String settingsId;

    /**
     * 설정 적용 완료 시간
     */
    private LocalDateTime appliedAt;
}