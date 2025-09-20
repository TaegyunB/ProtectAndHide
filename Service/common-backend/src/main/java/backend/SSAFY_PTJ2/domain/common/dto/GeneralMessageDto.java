package backend.SSAFY_PTJ2.domain.common.dto;

import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

import java.util.Map;

/**
 * 일반 메시지 DTO
 * Socket.IO 이벤트: "extension_message"
 */
@Data
@SuperBuilder
@NoArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class GeneralMessageDto extends CommonSocketDto {

    /**
     * 메시지 고유 ID
     */
    private String messageId;

    /**
     * 메시지 내용
     */
    private String content;

    /**
     * 메시지 데이터 (Base64 등)
     */
    private String data;

    /**
     * 메시지 타입
     */
    private MessageType type;

    /**
     * 추가 메타데이터
     */
    private Map<String, Object> metadata;

    /**
     * 메시지 타입 열거형
     */
    public enum MessageType {
        TEXT,           // 텍스트 메시지
        IMAGE,          // 이미지 메시지
        GENERAL,        // 일반 메시지
        NOTIFICATION    // 알림 메시지
    }
}