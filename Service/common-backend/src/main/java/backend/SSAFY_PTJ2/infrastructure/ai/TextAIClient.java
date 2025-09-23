package backend.SSAFY_PTJ2.infrastructure.ai;

import backend.SSAFY_PTJ2.domain.common.dto.AnalysisResult;
import backend.SSAFY_PTJ2.domain.common.dto.ProcessingRequest;
import backend.SSAFY_PTJ2.domain.common.service.AIAnalysisClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * 텍스트 AI 분석 클라이언트 구현체 - 개발자 B 담당
 *
 * TODO 개발자 B 구현 사항:
 * 1. 텍스트 AI 컨테이너 HTTP 클라이언트 설정 (RestTemplate/WebClient)
 * 2. 배치 텍스트 데이터 전송 최적화 (JSON 배열 형태)
 * 3. 타임아웃 및 재시도 로직 구현
 * 4. 응답 데이터 파싱 및 AnalysisResult 변환
 * 5. 에러 처리 및 예외 매핑
 * 6. 헬스체크 구현
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TextAIClient implements AIAnalysisClient {

    // TODO: 개발자 B가 HTTP 클라이언트 의존성 추가
    // private final RestTemplate restTemplate;
    // private final TextAIProperties aiProperties;

    @Override
    public AnalysisResult analyze(ProcessingRequest request) throws AIAnalysisException {
        // TODO: 개발자 B 구현
        // 1. ProcessingRequest에서 텍스트 데이터 추출 (배치 지원)
        // 2. AI 컨테이너 배치 API 엔드포인트 호출 (POST /api/text/batch-analyze)
        // 3. HTTP 응답을 AnalysisResult로 변환
        // 4. 에러 응답 시 적절한 AIAnalysisException 던지기

        log.info("텍스트 AI 분석 시작 - 요청 ID: {}", request.getRequestId());

        // 임시 구현 (개발자 B가 실제 HTTP 통신 로직으로 대체)
        return AnalysisResult.builder()
            .success(true)
//            .isHateful(false)
//            .confidenceScore(0.90)
//            .detectedCategories(java.util.List.of())
//            .hatefulRanges(java.util.List.of())
            .build();
    }

    @Override
    public boolean isHealthy() {
        // TODO: 개발자 B 구현
        // 1. 텍스트 AI 컨테이너의 /health 엔드포인트 호출
        // 2. 응답 상태 확인 (200 OK, 응답 시간 등)
        // 3. 연결 실패 시 false 반환

        log.debug("텍스트 AI 컨테이너 헬스체크");

        // 임시 구현 (개발자 B가 실제 헬스체크 로직으로 대체)
        return true;
    }

    @Override
    public boolean supportsRequestType(ProcessingRequest.RequestType requestType) {
        return requestType == ProcessingRequest.RequestType.TEXT_ANALYSIS;
    }

    @Override
    public ClientInfo getClientInfo() {
        // TODO: 개발자 B 구현
        // 1. 설정에서 텍스트 AI 컨테이너 정보 조회
        // 2. 현재 상태 확인
        // 3. ClientInfo 객체 생성

        return new ClientInfo(
            "TEXT_AI",
            "http://localhost:8002", // TODO: 설정에서 읽어오기
            "v1.0",
            30000,
            isHealthy()
        );
    }
}