# 팀 분업 가이드

## 🎯 분업 개요

현재 아키텍처의 핵심 구조는 **완성**되었으며, 각 팀이 독립적으로 작업할 수 있도록 인터페이스가 정의되어 있습니다.

### ✅ 완성된 컴포넌트
- ✅ **MessageSocketHandler**: Socket.IO 이벤트 핸들링
- ✅ **RedisQueueService**: Redis 큐 관리
- ✅ **BatchProcessor**: 배치 처리 로직
- ✅ **TextFilterUseCase**: 텍스트 필터링 비즈니스 로직
- ✅ **ImageFilterUseCase**: 이미지 필터링 비즈니스 로직
- ✅ **UserPreferenceService**: 사용자 개인설정 관리

### 🚧 구현 필요한 컴포넌트
- 🚧 **FastApiClient**: FastAPI 서비스 HTTP 클라이언트
- 🚧 **SocketResultSender**: Socket.IO 결과 전송 서비스
- 🚧 **FastAPI Raw Result DTOs**: FastAPI 응답 데이터 모델
- 🚧 **Redis Configuration**: Redis 연결 설정
- 🚧 **FastAPI 분석 서비스**: 외부 AI 분석 서비스

---

## 👥 팀별 분업 계획

### 1. 🔌 **Socket.IO 클라이언트 팀**
**담당자**: Frontend + Extension 개발자
**작업 범위**: 클라이언트 측 Socket.IO 연동

#### 구현할 이벤트들
```javascript
// 📤 클라이언트 → 서버 이벤트
socket.emit('text-analysis', {
  content: '분석할 텍스트',
  analysisType: 'PROFANITY',  // PROFANITY, SENTIMENT, KEYWORD, ALL
  language: 'ko'
});

socket.emit('image_filter_request', {
  imageData: 'data:image/png;base64,iVBORw0KGgo...',
  fileName: 'screenshot.png',
  mimeType: 'image/png',
  filterType: 'ALL',          // INAPPROPRIATE, VIOLENCE, ADULT, ALL
  filterLevel: 'MEDIUM'       // LOW, MEDIUM, HIGH
});

// 📥 서버 → 클라이언트 이벤트
socket.on('text_analysis_accepted', (data) => {
  console.log('텍스트 분석 접수:', data.jobId);
});

socket.on('text_filter_response', (result) => {
  // 텍스트 분석 결과 처리
  if (result.detectedIssues.length > 0) {
    // 문제 있는 텍스트 처리
  }
});

socket.on('image_filter_response', (result) => {
  // 이미지 분석 결과 처리
  if (result.result === 'BLOCKED') {
    // 차단된 이미지 처리
  }
});
```

#### 작업 포인트
1. **연결 관리**: Socket.IO 연결/재연결 로직
2. **에러 처리**: 네트워크 오류, 서버 오류 대응
3. **큐잉**: 대량 요청 시 클라이언트 측 큐잉
4. **결과 매칭**: jobId를 통한 요청-응답 매칭

---

### 2. 🔗 **FastAPI 클라이언트 팀**
**담당자**: Backend 개발자 (Spring 경험자)
**작업 범위**: Spring에서 FastAPI 서비스 호출

#### 구현할 클래스
```java
// 📁 infrastructure/fastapi/FastApiClient.java
@Service
public class FastApiClient {

    // 텍스트 배치 분석 호출
    public List<TextAnalysisRawResult> analyzeTextBatch(
        List<RedisQueueService.TextBatchItem> batch) {
        // HTTP POST /api/text/analyze/batch
    }

    // 이미지 배치 분석 호출
    public List<ImageAnalysisRawResult> analyzeImageBatch(
        List<RedisQueueService.ImageBatchItem> batch) {
        // HTTP POST /api/image/analyze/batch
    }
}
```

#### FastAPI 서비스 API 명세 (예상)
```http
POST /api/text/analyze/batch
Content-Type: application/json

[
  {
    "jobId": "job-001",
    "content": "분석할 텍스트",
    "analysisType": "ALL",
    "language": "ko"
  }
]

Response:
[
  {
    "jobId": "job-001",
    "originalText": "분석할 텍스트",
    "toxicityScore": 0.1,
    "profanityScore": 0.0,
    "detectedWords": []
  }
]
```

#### 작업 포인트
1. **HTTP 클라이언트**: RestTemplate 또는 WebClient 사용
2. **타임아웃 처리**: 배치 처리 시간 고려 (30초 이상)
3. **재시도 로직**: 네트워크 오류 시 자동 재시도
4. **로드 밸런싱**: 여러 FastAPI 인스턴스 지원

---

### 3. 📡 **Socket 결과 전송 팀**
**담당자**: Backend 개발자 (Socket.IO 경험자)
**작업 범위**: 분석 결과를 클라이언트에게 전송

#### 구현할 클래스
```java
// 📁 infrastructure/socket/SocketResultSender.java
@Component
public class SocketResultSender {

    // 텍스트 분석 결과 전송
    public void sendTextResult(String clientSessionId,
                              TextAnalysisResponseDto result) {
        // Socket.IO 클라이언트 찾기
        // 'text_filter_response' 이벤트 전송
    }

    // 이미지 분석 결과 전송
    public void sendImageResult(String clientSessionId,
                               ImageFilterResponseDto result) {
        // 'image_filter_response' 이벤트 전송
    }
}
```

#### 작업 포인트
1. **클라이언트 관리**: 연결된 클라이언트 세션 추적
2. **연결 상태 확인**: 클라이언트 연결 끊김 처리
3. **에러 전송**: 분석 실패 시 에러 이벤트 전송
4. **성능 최적화**: 대량 결과 전송 시 부하 분산

---

### 4. 📊 **FastAPI Raw Result DTO 팀**
**담당자**: Backend 개발자 (DTO 설계 경험자)
**작업 범위**: FastAPI 응답을 받을 DTO 클래스들

#### 구현할 DTO들
```java
// 📁 infrastructure/fastapi/dto/TextAnalysisRawResult.java
@Data
@Builder
public class TextAnalysisRawResult {
    private String jobId;
    private String originalText;
    private double toxicityScore;      // 0.0 ~ 1.0
    private double profanityScore;     // 0.0 ~ 1.0
    private List<String> detectedWords;
    private Map<String, Double> categoryScores; // 세부 카테고리별 점수
}

// 📁 infrastructure/fastapi/dto/ImageAnalysisRawResult.java
@Data
@Builder
public class ImageAnalysisRawResult {
    private String jobId;
    private String fileName;
    private String originalImageData;
    private double adultContentScore;      // 0.0 ~ 1.0
    private double violenceScore;          // 0.0 ~ 1.0
    private double inappropriateScore;     // 0.0 ~ 1.0
    private List<DetectedRegion> detectedRegions; // 문제 영역들

    @Data
    @Builder
    public static class DetectedRegion {
        private String type;        // "adult", "violence", "inappropriate"
        private double confidence;  // 0.0 ~ 1.0
        private int x, y, width, height; // Bounding box
    }
}
```

#### 작업 포인트
1. **FastAPI 팀과 협의**: 정확한 응답 스키마 확정
2. **Jackson 호환성**: JSON 직렬화/역직렬화 검증
3. **유효성 검증**: 필수 필드 및 범위 검증
4. **버전 관리**: FastAPI 스키마 변경 대응

---

### 5. 🔧 **Redis 설정 팀**
**담당자**: DevOps + Backend 개발자
**작업 범위**: Redis 연결 및 설정

#### 구현할 설정들
```java
// 📁 config/RedisConfig.java
@Configuration
@EnableRedisRepositories
public class RedisConfig {

    @Bean
    public RedisConnectionFactory redisConnectionFactory() {
        // Redis 연결 설정
    }

    @Bean
    public RedisTemplate<String, Object> redisTemplate() {
        // RedisTemplate 설정
        // JSON 시리얼라이저 설정
    }
}
```

```yaml
# application.yml
spring:
  redis:
    host: localhost
    port: 6379
    password: ${REDIS_PASSWORD:}
    timeout: 2000ms
    lettuce:
      pool:
        max-active: 8
        max-idle: 8
        min-idle: 0
```

#### 작업 포인트
1. **연결 풀 설정**: 동시 접속자 고려한 풀 크기 설정
2. **시리얼라이저**: JSON 기반 데이터 저장 설정
3. **모니터링**: Redis 성능 지표 수집
4. **백업 전략**: 데이터 영속성 고려

---

### 6. 🤖 **FastAPI 분석 서비스 팀**
**담당자**: AI/ML 개발자 (Python)
**작업 범위**: 텍스트/이미지 AI 분석 서비스

#### 구현할 API들
```python
# FastAPI 텍스트 분석 서비스
@app.post("/api/text/analyze/batch")
async def analyze_text_batch(requests: List[TextAnalysisRequest]):
    results = []
    for req in requests:
        # AI 모델을 통한 텍스트 분석
        # - 독성 점수 계산
        # - 욕설 탐지
        # - 감정 분석 등
        result = TextAnalysisResult(
            jobId=req.jobId,
            toxicityScore=analyze_toxicity(req.content),
            profanityScore=detect_profanity(req.content),
            # ...
        )
        results.append(result)
    return results

# FastAPI 이미지 분석 서비스
@app.post("/api/image/analyze/batch")
async def analyze_image_batch(requests: List[ImageAnalysisRequest]):
    # 이미지 AI 분석 로직
    pass
```

#### 작업 포인트
1. **AI 모델 선택**: 텍스트/이미지 분석에 적합한 모델
2. **배치 처리**: 여러 요청을 효율적으로 처리
3. **성능 최적화**: GPU 활용, 모델 최적화
4. **에러 처리**: 분석 실패 시 적절한 응답

---

## 🔄 팀 간 협업 워크플로우

### 1. 개발 순서
```
1. Redis 설정 팀 → Redis 환경 구축
2. FastAPI Raw Result DTO 팀 → 데이터 모델 정의
3. FastAPI 분석 서비스 팀 → AI 서비스 구현
4. FastAPI 클라이언트 팀 → Spring-FastAPI 연동
5. Socket 결과 전송 팀 → 결과 전송 로직
6. Socket.IO 클라이언트 팀 → 프론트엔드 연동
```

### 2. 통합 테스트 시나리오
```
1. 클라이언트에서 텍스트 분석 요청
2. Redis 큐에 저장 확인
3. 배치 처리 트리거 확인
4. FastAPI 호출 및 응답 확인
5. 비즈니스 룰 적용 확인
6. 클라이언트 결과 수신 확인
```

### 3. 인터페이스 문서
각 팀은 다음 인터페이스를 준수해야 합니다:

#### FastAPI 클라이언트 → UseCase
```java
// 호출할 메서드들 (이미 정의됨)
textFilterUseCase.processAnalysisResults(rawResults);
imageFilterUseCase.processAnalysisResults(rawResults);
```

#### UseCase → Socket 결과 전송
```java
// 호출할 메서드들 (이미 정의됨)
socketResultSender.sendTextResult(clientSessionId, finalResult);
socketResultSender.sendImageResult(clientSessionId, finalResult);
```

---

## 🧪 테스트 가이드

### 단위 테스트
각 팀은 자신의 컴포넌트에 대한 단위 테스트를 작성해야 합니다.

```java
// 예시: FastAPI 클라이언트 테스트
@Test
public void testAnalyzeTextBatch() {
    // given
    List<TextBatchItem> batch = createTestBatch();

    // when
    List<TextAnalysisRawResult> results = fastApiClient.analyzeTextBatch(batch);

    // then
    assertThat(results).hasSize(5);
    assertThat(results.get(0).getJobId()).isEqualTo("job-001");
}
```

### 통합 테스트
```java
@SpringBootTest
@TestPropertySource(locations = "classpath:application-test.properties")
public class IntegrationTest {

    @Test
    public void testFullTextAnalysisFlow() {
        // 전체 플로우 테스트
        // Socket.IO 요청 → Redis → 배치처리 → 결과전송
    }
}
```

---

## 📋 완료 체크리스트

### FastAPI 클라이언트 팀
- [ ] FastApiClient.java 구현
- [ ] HTTP 타임아웃 설정
- [ ] 재시도 로직 구현
- [ ] 단위 테스트 작성

### Socket 결과 전송 팀
- [ ] SocketResultSender.java 구현
- [ ] 클라이언트 연결 상태 체크
- [ ] 에러 이벤트 전송 로직
- [ ] 단위 테스트 작성

### FastAPI Raw Result DTO 팀
- [ ] TextAnalysisRawResult.java 구현
- [ ] ImageAnalysisRawResult.java 구현
- [ ] Jackson 시리얼라이제이션 테스트
- [ ] 유효성 검증 로직

### Redis 설정 팀
- [ ] RedisConfig.java 구현
- [ ] application.yml Redis 설정
- [ ] 연결 풀 설정 최적화
- [ ] 모니터링 설정

### FastAPI 분석 서비스 팀
- [ ] 텍스트 배치 분석 API
- [ ] 이미지 배치 분석 API
- [ ] AI 모델 통합
- [ ] 성능 벤치마크

### Socket.IO 클라이언트 팀
- [ ] 클라이언트 Socket.IO 연동
- [ ] 이벤트 핸들러 구현
- [ ] 에러 처리 로직
- [ ] 대량 요청 테스트

모든 팀의 작업이 완료되면 **최종 통합 테스트**를 진행합니다!