# Common Backend 아키텍처 및 폴더 구조

## 📁 프로젝트 폴더 구조

```
src/main/java/backend/SSAFY_PTJ2/
├── adapter/                          # 어댑터 레이어 (외부 인터페이스)
│   └── api/
│       └── socketio/
│           └── MessageSocketHandler.java      # Socket.IO 이벤트 핸들러
│
├── application/                      # 애플리케이션 레이어 (유즈케이스)
│   ├── MessageApplicationService.java        # 기존 메시지 처리 서비스
│   ├── textfilter/
│   │   └── TextFilterUseCase.java           # 텍스트 필터링 비즈니스 로직
│   └── imagefilter/
│       └── ImageFilterUseCase.java          # 이미지 필터링 비즈니스 로직
│
├── domain/                          # 도메인 레이어 (핵심 비즈니스 모델)
│   ├── common/
│   │   └── dto/
│   │       ├── CommonSocketDto.java         # 공통 소켓 DTO 기본 클래스
│   │       ├── GeneralMessageDto.java       # 일반 메시지 DTO
│   │       └── MessageDto.java              # 기존 메시지 DTO
│   ├── textfilter/
│   │   └── dto/
│   │       ├── TextAnalysisRequestDto.java  # 텍스트 분석 요청 DTO
│   │       └── TextAnalysisResponseDto.java # 텍스트 분석 응답 DTO
│   └── imagefilter/
│       └── dto/
│           ├── ImageFilterRequestDto.java   # 이미지 필터링 요청 DTO
│           └── ImageFilterResponseDto.java  # 이미지 필터링 응답 DTO
│
└── infrastructure/                  # 인프라스트럭처 레이어 (외부 시스템 연동)
    ├── redis/
    │   ├── RedisQueueService.java          # Redis 큐 관리 서비스
    │   └── BatchProcessor.java            # 배치 처리 관리자
    ├── user/
    │   ├── UserPreferenceService.java      # 사용자 개인설정 서비스
    │   └── dto/
    │       ├── UserTextPreference.java     # 사용자 텍스트 설정 DTO
    │       └── UserImagePreference.java    # 사용자 이미지 설정 DTO
    ├── fastapi/
    │   ├── FastApiClient.java              # FastAPI 클라이언트 (TODO)
    │   └── dto/
    │       ├── TextAnalysisRawResult.java  # FastAPI 텍스트 원시 결과 (TODO)
    │       └── ImageAnalysisRawResult.java # FastAPI 이미지 원시 결과 (TODO)
    ├── socket/
    │   └── SocketResultSender.java         # Socket.IO 결과 전송 서비스 (TODO)
    └── connector/
        └── DockerMessageClient.java        # 기존 Docker 클라이언트
```

## 🏗️ 시스템 아키텍처 개요

### 전체 데이터 플로우
```
익스텐션 클라이언트
    ↓ (Socket.IO)
MessageSocketHandler
    ↓ (작업 ID 생성, Redis 저장)
RedisQueueService
    ↓ (배치 크기 도달 시)
BatchProcessor
    ↓ (HTTP 동기 호출)
FastAPI 분석 서비스
    ↓ (원시 분석 결과)
TextFilterUseCase / ImageFilterUseCase
    ↓ (개인설정 적용, 비즈니스 룰)
SocketResultSender
    ↓ (Socket.IO)
익스텐션 클라이언트
```

## 🔄 핵심 컴포넌트 설명

### 1. 작업 큐 시스템
우리 시스템의 핵심은 **비동기 배치 처리**를 통한 대용량 실시간 처리입니다.

#### 작업 큐 (Task Queue)
- **목적**: 익스텐션에서 오는 대량의 분석 요청을 효율적으로 처리
- **구현**: Redis List 자료구조 사용
- **특징**: FIFO(First In, First Out) 방식

#### 텍스트 큐 (Text Queue)
- **Redis Key**: `text_analysis_queue`
- **데이터 형태**: `"jobId:requestJson"` 문자열
- **배치 크기**: 5개 (설정 가능)
- **처리 방식**:
  ```redis
  LPUSH text_analysis_queue "job-001:{content:'안녕하세요',...}"
  RPOP text_analysis_queue  # 배치 처리 시 FIFO로 추출
  ```

#### 이미지 큐 (Image Queue)
- **Redis Key**: `image_analysis_queue`
- **데이터 형태**: `"jobId:requestJson"` 문자열
- **배치 크기**: 5개 (설정 가능)
- **처리 방식**:
  ```redis
  LPUSH image_analysis_queue "job-002:{imageData:'base64...',...}"
  RPOP image_analysis_queue  # 배치 처리 시 FIFO로 추출
  ```

### 2. 결과 매핑 (Result Mapping)
비동기 처리에서 가장 중요한 것은 **어떤 결과를 어떤 클라이언트에게 보낼지** 추적하는 것입니다.

#### 결과 맵 (Result Map)
- **Redis Key**: `job_client_mapping`
- **자료구조**: Redis Hash
- **용도**: 작업 ID와 클라이언트 세션 ID 매핑
- **사용 예시**:
  ```redis
  HSET job_client_mapping "job-001" "session-abc"
  HSET job_client_mapping "job-002" "session-def"
  HGET job_client_mapping "job-001"  # → "session-abc"
  ```

### 3. 배치 처리 (Batch Processing)
개별 요청 대신 여러 요청을 모아서 한 번에 처리하여 성능을 극대화합니다.

#### 배치 처리 트리거 조건
1. **큐 크기 기준**: 5개 작업이 쌓이면 자동 실행
2. **시간 기준**: 추후 스케줄러 추가 예정 (예: 1초마다)
3. **우선순위 기준**: 추후 확장 가능

#### 배치 처리 흐름
```
[큐에 5개 작업 쌓임]
    ↓
[BatchProcessor.triggerXXXBatchProcessing()]
    ↓
[RedisQueueService.getXXXBatch()] - 큐에서 5개 추출
    ↓
[FastApiClient.analyzeXXXBatch()] - HTTP 동기 호출
    ↓
[XXXFilterUseCase.processAnalysisResults()] - 비즈니스 룰 적용
```

## 🎯 Redis 자료구조 상세 매핑

### Hash 자료구조 사용
```redis
# 작업-클라이언트 매핑
job_client_mapping = {
  "job-001": "session-abc",
  "job-002": "session-def",
  "job-003": "session-abc"
}

# 사용자 텍스트 설정
user_text_preference:session-abc = {
  "sensitivityLevel": "0.7",
  "blockProfanity": "true",
  "customBlockWords": "[\"단어1\",\"단어2\"]"
}

# 사용자 이미지 설정
user_image_preference:session-abc = {
  "filterLevel": "MEDIUM",
  "blockAdultContent": "true",
  "blockViolence": "true"
}
```

### List 자료구조 사용
```redis
# 텍스트 분석 큐 (FIFO)
text_analysis_queue = [
  "job-003:{content:'좋은 하루'}",
  "job-002:{content:'안녕하세요'}",
  "job-001:{content:'반갑습니다'}"
]

# 이미지 분석 큐 (FIFO)
image_analysis_queue = [
  "job-006:{imageData:'iVBORw0KGgo...'}",
  "job-005:{imageData:'data:image/png...'}",
  "job-004:{imageData:'base64data...'}"
]
```

### Redis 명령어 사용 패턴
```redis
# 1. 작업 등록
HSET job_client_mapping "job-001" "session-abc"
LPUSH text_analysis_queue "job-001:{...}"

# 2. 배치 처리
RPOP text_analysis_queue  # 가장 오래된 작업부터
RPOP text_analysis_queue
RPOP text_analysis_queue
RPOP text_analysis_queue
RPOP text_analysis_queue  # 5개 추출

# 3. 결과 전송
HGET job_client_mapping "job-001"  # 클라이언트 세션 조회
HDEL job_client_mapping "job-001"  # 완료된 작업 정리
```

## ⚡ 성능 최적화 전략

### 1. 배치 처리를 통한 처리량 극대화
- **개별 요청**: 1000개 요청 = 1000번 HTTP 호출
- **배치 처리**: 1000개 요청 = 200번 HTTP 호출 (5개씩 묶음)
- **성능 향상**: 약 5배 처리량 증가

### 2. Redis 메모리 기반 고속 처리
- **큐 조작**: O(1) 시간복잡도
- **매핑 조회**: O(1) 시간복잡도
- **동시성**: Redis의 단일 스레드 모델로 Race Condition 방지

### 3. 비동기 파이프라인
```
클라이언트 요청 → 즉시 응답 (작업 접수 확인)
     ↓
백그라운드 배치 처리 → 완료 시 결과 전송
```

## 🔧 확장성 고려사항

### 1. 수평 확장
- **Redis Cluster**: 큐와 매핑을 여러 노드에 분산
- **다중 BatchProcessor**: 여러 인스턴스에서 동시 배치 처리
- **로드 밸런싱**: Socket.IO 서버 다중화

### 2. 모니터링 포인트
- **큐 길이**: 실시간 모니터링으로 병목 지점 파악
- **배치 처리 시간**: FastAPI 응답 시간 추적
- **에러율**: 실패한 작업 비율 모니터링

### 3. 장애 복구
- **재시도 로직**: FastAPI 호출 실패 시 자동 재시도
- **데드레터 큐**: 반복 실패한 작업 별도 보관
- **서킷 브레이커**: FastAPI 서비스 장애 시 부하 차단