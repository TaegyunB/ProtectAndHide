package backend.SSAFY_PTJ2.application;

import backend.SSAFY_PTJ2.domain.common.dto.GeneralMessageDto;
import backend.SSAFY_PTJ2.domain.common.dto.MessageDto;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAnalysisRequestDto;
import backend.SSAFY_PTJ2.domain.textfilter.dto.TextAnalysisResponseDto;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterRequestDto;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.ImageFilterResponseDto;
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
    public GeneralMessageDto processMessage(GeneralMessageDto messageDto) {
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
            return createGeneralErrorResponse(messageDto, e.getMessage());
        }
    }

    /**
     * 텍스트 필터링 처리 유스케이스
     * @param requestDto 필터링할 텍스트 요청
     * @return 필터링된 결과
     */
    public TextAnalysisResponseDto processTextFilter(TextAnalysisRequestDto requestDto) {
        log.info("텍스트 필터링 처리 시작: {}", requestDto.getSenderId());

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
            return createTextErrorResponse(requestDto, e.getMessage());
        }
    }

    /**
     * 이미지 필터링 처리 유스케이스
     * @param requestDto 필터링할 이미지 요청
     * @return 필터링된 결과
     */
    public ImageFilterResponseDto processImageFilter(ImageFilterRequestDto requestDto) {
        log.info("이미지 필터링 처리 시작: {}", requestDto.getSenderId());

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
            return createImageErrorResponse(requestDto, e.getMessage());
        }
    }

    /**
     * 일반 메시지 에러 응답 생성
     */
    private GeneralMessageDto createGeneralErrorResponse(GeneralMessageDto originalMessage, String errorMessage) {
        return GeneralMessageDto.builder()
                .messageId(originalMessage.getMessageId() != null ?
                    originalMessage.getMessageId() : UUID.randomUUID().toString())
                .type(originalMessage.getType())
                .content("처리 실패")
                .status(GeneralMessageDto.ProcessStatus.FAILED)
                .errorMessage(errorMessage)
                .timestamp(LocalDateTime.now())
                .senderId(originalMessage.getSenderId())
                .build();
    }

    /**
     * 텍스트 분석 에러 응답 생성
     */
    private TextAnalysisResponseDto createTextErrorResponse(TextAnalysisRequestDto originalRequest, String errorMessage) {
        return TextAnalysisResponseDto.builder()
                .originalText(originalRequest.getContent())
                .status(TextAnalysisResponseDto.ProcessStatus.FAILED)
                .errorMessage(errorMessage)
                .timestamp(LocalDateTime.now())
                .senderId(originalRequest.getSenderId())
                .build();
    }

    /**
     * 이미지 필터링 에러 응답 생성
     */
    private ImageFilterResponseDto createImageErrorResponse(ImageFilterRequestDto originalRequest, String errorMessage) {
        return ImageFilterResponseDto.builder()
                .originalFileName(originalRequest.getFileName())
                .result(ImageFilterResponseDto.FilterResult.BLOCKED)
                .status(ImageFilterResponseDto.ProcessStatus.FAILED)
                .errorMessage(errorMessage)
                .timestamp(LocalDateTime.now())
                .senderId(originalRequest.getSenderId())
                .build();
    }
}