package backend.SSAFY_PTJ2.application;

import backend.SSAFY_PTJ2.domain.common.dto.MessageDto;
import backend.SSAFY_PTJ2.domain.common.service.MessageService;
import backend.SSAFY_PTJ2.infrastructure.connector.DockerMessageClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * 메시지 애플리케이션 서비스
 * 유스케이스 흐름을 관리하고 도메인 서비스와 인프라스트럭처를 조율
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MessageApplicationService {

    private final MessageService messageService;
    private final DockerMessageClient dockerMessageClient;

    /**
     * 일반 메시지 처리 유스케이스
     * @param messageDto 처리할 메시지
     * @return 처리된 메시지
     */
    public MessageDto processMessage(MessageDto messageDto) {
        log.info("일반 메시지 처리 시작: {}", messageDto.getMessageId());

        try {
            // 1. 메시지 검증 및 정제 (도메인 서비스)
            MessageDto validatedMessage = messageService.validateAndCleanMessage(messageDto);

            // 2. 처리 상태 업데이트
            validatedMessage.setStatus(MessageDto.ProcessStatus.PROCESSING);
            validatedMessage.setTimestamp(LocalDateTime.now());

            // 3. Docker 컨테이너로 메시지 전송
            MessageDto processedMessage = dockerMessageClient.sendMessageProcessRequest(validatedMessage);

            // 4. 결과 후처리 (도메인 서비스)
            MessageDto finalMessage = messageService.postProcessMessage(processedMessage);

            log.info("일반 메시지 처리 완료: {}", finalMessage.getMessageId());
            return finalMessage;

        } catch (Exception e) {
            log.error("일반 메시지 처리 중 오류 발생: {}", e.getMessage(), e);
            return createErrorResponse(messageDto, e.getMessage());
        }
    }

    /**
     * 텍스트 필터링 처리 유스케이스
     * @param messageDto 필터링할 텍스트 메시지
     * @return 필터링된 메시지
     */
    public MessageDto processTextFilter(MessageDto messageDto) {
        log.info("텍스트 필터링 처리 시작: {}", messageDto.getMessageId());

        try {
            // 1. 텍스트 메시지 검증 (도메인 서비스)
            MessageDto validatedMessage = messageService.validateTextMessage(messageDto);

            // 2. 처리 상태 업데이트
            validatedMessage.setStatus(MessageDto.ProcessStatus.PROCESSING);
            validatedMessage.setType(MessageDto.MessageType.FILTER_REQUEST);

            // 3. Docker 컨테이너로 텍스트 필터링 요청
            MessageDto filteredMessage = dockerMessageClient.sendTextFilterRequest(validatedMessage);

            // 4. 필터링 결과 후처리 (도메인 서비스)
            MessageDto finalMessage = messageService.postProcessFilterResult(filteredMessage);

            log.info("텍스트 필터링 처리 완료: {}", finalMessage.getMessageId());
            return finalMessage;

        } catch (Exception e) {
            log.error("텍스트 필터링 처리 중 오류 발생: {}", e.getMessage(), e);
            return createErrorResponse(messageDto, e.getMessage());
        }
    }

    /**
     * 이미지 필터링 처리 유스케이스
     * @param messageDto 필터링할 이미지 메시지
     * @return 필터링된 메시지
     */
    public MessageDto processImageFilter(MessageDto messageDto) {
        log.info("이미지 필터링 처리 시작: {}", messageDto.getMessageId());

        try {
            // 1. 이미지 메시지 검증 (도메인 서비스)
            MessageDto validatedMessage = messageService.validateImageMessage(messageDto);

            // 2. 처리 상태 업데이트
            validatedMessage.setStatus(MessageDto.ProcessStatus.PROCESSING);
            validatedMessage.setType(MessageDto.MessageType.FILTER_REQUEST);

            // 3. Docker 컨테이너로 이미지 필터링 요청
            MessageDto filteredMessage = dockerMessageClient.sendImageFilterRequest(validatedMessage);

            // 4. 필터링 결과 후처리 (도메인 서비스)
            MessageDto finalMessage = messageService.postProcessFilterResult(filteredMessage);

            log.info("이미지 필터링 처리 완료: {}", finalMessage.getMessageId());
            return finalMessage;

        } catch (Exception e) {
            log.error("이미지 필터링 처리 중 오류 발생: {}", e.getMessage(), e);
            return createErrorResponse(messageDto, e.getMessage());
        }
    }

    /**
     * 에러 응답 생성
     * @param originalMessage 원본 메시지
     * @param errorMessage 에러 메시지
     * @return 에러 응답 메시지
     */
    private MessageDto createErrorResponse(MessageDto originalMessage, String errorMessage) {
        return MessageDto.builder()
                .messageId(originalMessage.getMessageId() != null ?
                    originalMessage.getMessageId() : UUID.randomUUID().toString())
                .type(originalMessage.getType())
                .content("처리 실패")
                .status(MessageDto.ProcessStatus.FAILED)
                .errorMessage(errorMessage)
                .timestamp(LocalDateTime.now())
                .senderId(originalMessage.getSenderId())
                .build();
    }
}