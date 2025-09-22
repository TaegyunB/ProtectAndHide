package backend.SSAFY_PTJ2.domain.imagefilter.dto;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/**
 * 이미지 AI 컨테이너 요청 DTO - 개발자 B 담당
 *
 * 외부 이미지 AI 컨테이너(/predict/batch)와의 HTTP 통신에 사용되는 요청 DTO입니다.
 * Form-data 형태로 다중 이미지를 배치 전송합니다.
 */
@Getter
@Builder
public class ImageAIRequest {

    /**
     * 배치 이미지 데이터 목록
     * Form-data의 files 필드에 해당
     */
    private final List<ImageFile> imageFiles;

    /**
     * 이미지 파일 정보
     */
    @Getter
    @Builder
    public static class ImageFile {

        /**
         * 클라이언트에서 제공한 식별자 (elementId)
         * AI 컨테이너 응답의 id 필드로 그대로 반환됨
         */
        private final String id;

        /**
         * 파일명 (확장자 포함)
         * 예: "image1.jpg", "photo.png"
         */
        private final String filename;

        /**
         * 이미지 바이너리 데이터
         * Multipart file로 전송될 실제 이미지 데이터
         */
        private final byte[] imageData;

        /**
         * MIME 타입
         * 예: "image/jpeg", "image/png"
         */
        private final String mimeType;

        /**
         * 파일 크기 (bytes)
         * 1MB 이하로 제한
         */
        private final long size;
    }
}