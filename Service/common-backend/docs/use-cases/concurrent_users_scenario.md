# 동시 접속자 시나리오: A, B, C 사용자 + Lazy Loading

## 📝 시나리오 개요

**상황**: 3명의 익스텐션 사용자(A, B, C)가 거의 동시에 웹페이지에 접속하여 대량의 이미지와 텍스트 분석 요청을 보내는 상황. 특히 사용자 A는 lazy loading 페이지에서 스크롤할 때마다 추가 요청을 발생시킴.

**시간대**: 오후 2:00 ~ 2:05 (5분간)
**예상 요청량**: 총 150+ 개 요청 (텍스트 70개, 이미지 80개)

---

## 👥 사용자 프로필

### 사용자 A (학생, 민감한 설정)
- **페이지**: SNS 무한 스크롤 피드
- **설정**: 높은 민감도 (0.8), 욕설 차단 ON
- **행동 패턴**: 5초마다 스크롤하여 새 콘텐츠 로드

### 사용자 B (직장인, 보통 설정)
- **페이지**: 뉴스 사이트 메인 페이지
- **설정**: 보통 민감도 (0.5), 이미지 필터 MEDIUM
- **행동 패턴**: 페이지 로드 후 기사들 클릭

### 사용자 C (성인, 관대한 설정)
- **페이지**: 온라인 쇼핑몰 상품 페이지
- **설정**: 낮은 민감도 (0.2), 필터링 최소화
- **행동 패턴**: 상품 이미지들 빠르게 훑어보기

---

## ⏰ 시간별 상세 플로우

### 14:00:00 - 초기 접속 (폭발적 요청)

#### 14:00:00.000 - 사용자 A 접속
```
🔌 [Socket.IO] 사용자 A 연결: session-aaa
📤 [요청 1-5] 텍스트 분석 5개 (SNS 포스트 텍스트들)
📤 [요청 6-15] 이미지 분석 10개 (프로필 사진, 포스트 이미지들)
```

#### 14:00:00.500 - 사용자 B 접속 (거의 동시)
```
🔌 [Socket.IO] 사용자 B 연결: session-bbb
📤 [요청 16-25] 텍스트 분석 10개 (뉴스 제목, 요약들)
📤 [요청 26-35] 이미지 분석 10개 (뉴스 썸네일들)
```

#### 14:00:01.000 - 사용자 C 접속
```
🔌 [Socket.IO] 사용자 C 연결: session-ccc
📤 [요청 36-40] 텍스트 분석 5개 (상품 제목들)
📤 [요청 41-55] 이미지 분석 15개 (상품 이미지들)
```

### 🏗️ 백엔드에서 일어나는 일들

#### 14:00:00.000 - MessageSocketHandler 처리
```java
// 사용자 A의 텍스트 요청 1
DataListener<TextAnalysisRequestDto> onTextFilterRequest = (client, data, ackSender) -> {
    String jobId = UUID.randomUUID().toString(); // → "job-001-text"

    // Redis 매핑 저장
    redisQueueService.mapJobToClient("job-001-text", "session-aaa");

    // Redis 텍스트 큐에 추가
    redisQueueService.addToTextQueue("job-001-text", data);

    // 클라이언트 응답
    client.sendEvent("text_analysis_accepted", {
        "jobId": "job-001-text",
        "message": "텍스트 분석 요청이 접수되었습니다"
    });
}
```

#### Redis 상태 변화
```redis
# 14:00:00.100 - 첫 5개 요청 후
LLEN text_analysis_queue → 5

text_analysis_queue = [
  "job-005-text:{'content':'SNS 포스트 5',...}",
  "job-004-text:{'content':'SNS 포스트 4',...}",
  "job-003-text:{'content':'SNS 포스트 3',...}",
  "job-002-text:{'content':'SNS 포스트 2',...}",
  "job-001-text:{'content':'SNS 포스트 1',...}"
]

job_client_mapping = {
  "job-001-text": "session-aaa",
  "job-002-text": "session-aaa",
  "job-003-text": "session-aaa",
  "job-004-text": "session-aaa",
  "job-005-text": "session-aaa"
}
```

#### 14:00:00.102 - 첫 번째 배치 처리 트리거! 🚀
```java
// RedisQueueService.addToTextQueue()에서 자동 호출
if (queueSize >= BATCH_SIZE) { // 5개 도달!
    batchProcessor.triggerTextBatchProcessing();
}
```

#### BatchProcessor 실행 과정
```java
public void triggerTextBatchProcessing() {
    log.info("=== 텍스트 배치 처리 시작 ===");

    // 1. Redis에서 5개 작업 추출
    List<TextBatchItem> batch = redisQueueService.getTextBatch();
    // batch = [job-001-text, job-002-text, job-003-text, job-004-text, job-005-text]

    // 2. FastAPI 호출 (동기, 약 2-3초 소요)
    List<TextAnalysisRawResult> rawResults = fastApiClient.analyzeTextBatch(batch);

    // 3. UseCase로 전달
    textFilterUseCase.processAnalysisResults(rawResults);
}
```

### 14:00:01.500 - 동시 요청 폭증 구간

이 시점에서 3명의 사용자가 모두 접속하여 대량 요청이 몰림:

#### Redis 큐 상태
```redis
# 텍스트 큐
LLEN text_analysis_queue → 15  # 배치 처리 중이므로 새 요청들 대기

text_analysis_queue = [
  "job-020-text:사용자B-뉴스10",
  "job-019-text:사용자B-뉴스9",
  ...
  "job-011-text:사용자B-뉴스1",
  "job-010-text:사용자A-SNS10",
  ...
  "job-006-text:사용자A-SNS6"
]

# 이미지 큐
LLEN image_analysis_queue → 35  # 대량의 이미지 요청 대기

image_analysis_queue = [
  "job-055-img:사용자C-상품15",
  "job-054-img:사용자C-상품14",
  ...
  "job-026-img:사용자B-뉴스1",
  "job-016-img:사용자A-SNS10",
  ...
  "job-006-img:사용자A-SNS1"
]
```

#### 배치 처리 연쇄 반응 🔄
```
14:00:01.500 - 텍스트 큐 15개 → 3번의 배치 처리 대기
14:00:01.600 - 이미지 큐 35개 → 7번의 배치 처리 대기
```

### 14:00:03.000 - 첫 번째 배치 결과 처리

#### FastAPI에서 결과 수신
```json
[
  {
    "jobId": "job-001-text",
    "originalText": "오늘 정말 좋은 날이네요!",
    "toxicityScore": 0.05,
    "profanityScore": 0.0,
    "detectedWords": []
  },
  {
    "jobId": "job-002-text",
    "originalText": "이 바보같은 시스템 뭐야",
    "toxicityScore": 0.3,
    "profanityScore": 0.8,
    "detectedWords": ["바보"]
  }
  // ... 3개 더
]
```

#### TextFilterUseCase 비즈니스 룰 적용
```java
// job-001-text: 사용자 A (민감도 0.8)
if (toxicityScore(0.05) > userSensitivity(0.8)) → false
if (blockProfanity(true) && profanityScore(0.0) > 0.3) → false
// 결과: 통과 ✅

// job-002-text: 사용자 A (민감도 0.8)
if (toxicityScore(0.3) > userSensitivity(0.8)) → false
if (blockProfanity(true) && profanityScore(0.8) > 0.3) → true
// 결과: "이 ***같은 시스템 뭐야" (마스킹 처리) ⚠️
```

#### 결과 전송
```java
// SocketResultSender.sendTextResult()
socketIOServer.getClient("session-aaa")
    .sendEvent("text_filter_response", {
        "originalText": "오늘 정말 좋은 날이네요!",
        "filteredText": "오늘 정말 좋은 날이네요!",
        "detectedIssues": [],
        "status": "COMPLETED"
    });

socketIOServer.getClient("session-aaa")
    .sendEvent("text_filter_response", {
        "originalText": "이 바보같은 시스템 뭐야",
        "filteredText": "이 ***같은 시스템 뭐야",
        "detectedIssues": [
            {
                "type": "PROFANITY",
                "description": "욕설 감지 및 마스킹 처리",
                "severity": 0.8
            }
        ],
        "status": "COMPLETED"
    });
```

### 14:00:05.000 - 사용자 A의 Lazy Loading 시작

#### 첫 번째 스크롤
```
📤 [요청 56-60] 텍스트 분석 5개 (새 SNS 포스트들)
📤 [요청 61-70] 이미지 분석 10개 (새 이미지들)
```

#### 14:00:10.000 - 두 번째 스크롤
```
📤 [요청 71-75] 텍스트 분석 5개
📤 [요청 76-85] 이미지 분석 10개
```

### 시스템 처리 능력 확인

#### 처리량 계산
```
배치 크기: 5개
FastAPI 응답 시간: 평균 2-3초
초당 처리 가능량:
- 텍스트: 약 1.7개 배치/초 = 8-9개 요청/초
- 이미지: 약 1.5개 배치/초 = 7-8개 요청/초 (이미지가 더 무겁다고 가정)
```

#### 대기 시간 예측
```
14:00:01.500 시점:
- 텍스트 큐: 15개 → 약 3-4초 후 모두 처리
- 이미지 큐: 35개 → 약 10-12초 후 모두 처리

사용자별 응답 지연:
- 사용자 A: 첫 요청들은 즉시 처리, 나중 요청들은 3-10초 지연
- 사용자 B: 중간 순서, 5-8초 지연
- 사용자 C: 나중 순서, 8-12초 지연
```

---

## 🔍 Redis 데이터 추적

### 14:00:01.500 시점의 전체 Redis 상태
```redis
# 작업-클라이언트 매핑 (55개 작업)
job_client_mapping = {
  "job-001-text": "session-aaa",
  "job-002-text": "session-aaa",
  ...
  "job-020-text": "session-bbb",
  "job-021-text": "session-bbb",
  ...
  "job-040-text": "session-ccc",
  "job-041-img": "session-ccc",
  ...
  "job-055-img": "session-ccc"
}

# 사용자별 개인설정
user_text_preference:session-aaa = {
  "sensitivityLevel": "0.8",
  "blockProfanity": "true",
  "customBlockWords": "[\"바보\", \"멍청이\"]"
}

user_text_preference:session-bbb = {
  "sensitivityLevel": "0.5",
  "blockProfanity": "true",
  "customBlockWords": "[]"
}

user_text_preference:session-ccc = {
  "sensitivityLevel": "0.2",
  "blockProfanity": "false",
  "customBlockWords": "[]"
}

user_image_preference:session-aaa = {
  "filterLevel": "HIGH",
  "blockAdultContent": "true",
  "blockViolence": "true"
}

user_image_preference:session-bbb = {
  "filterLevel": "MEDIUM",
  "blockAdultContent": "true",
  "blockViolence": "true"
}

user_image_preference:session-ccc = {
  "filterLevel": "LOW",
  "blockAdultContent": "false",
  "blockViolence": "false"
}
```

---

## 📊 사용자별 결과 차이 분석

### 동일한 콘텐츠에 대한 서로 다른 결과

#### 텍스트: "이런 바보같은 일이 있나"
```
사용자 A (민감도 0.8, 욕설차단 ON):
→ "이런 ***같은 일이 있나" (마스킹 처리)
→ detectedIssues: [PROFANITY]

사용자 B (민감도 0.5, 욕설차단 ON):
→ "이런 ***같은 일이 있나" (마스킹 처리)
→ detectedIssues: [PROFANITY]

사용자 C (민감도 0.2, 욕설차단 OFF):
→ "이런 바보같은 일이 있나" (원문 그대로)
→ detectedIssues: [] (욕설 감지했지만 마스킹 안함)
```

#### 이미지: 경미한 폭력 장면 (violence score: 0.4)
```
사용자 A (HIGH 필터, 차단 ON):
→ threshold: 0.2, 0.4 > 0.2 → BLOCKED ❌

사용자 B (MEDIUM 필터, 차단 ON):
→ threshold: 0.5, 0.4 < 0.5 → ALLOWED ✅

사용자 C (LOW 필터, 차단 OFF):
→ threshold: 0.8, 차단 설정 OFF → ALLOWED ✅
```

---

## 🚀 성능 최적화 포인트

### 1. 배치 크기 최적화
```
현재: 5개/배치
고려사항:
- 텍스트: 더 큰 배치 가능 (10-20개)
- 이미지: 현재 크기 적절 (메모리 사용량 고려)
```

### 2. 동적 배치 크기
```java
// 큐 크기에 따른 동적 조정
if (queueSize > 50) {
    batchSize = 10;  // 급한 상황에서 큰 배치
} else if (queueSize > 20) {
    batchSize = 7;
} else {
    batchSize = 5;   // 기본값
}
```

### 3. 우선순위 큐
```java
// 사용자 등급별 우선순위
if (userTier == "PREMIUM") {
    priorityQueue.add(request);  // 우선 처리
} else {
    normalQueue.add(request);    // 일반 처리
}
```

---

## 🔧 모니터링 지표

### 실시간 모니터링 대상
```
1. 큐 길이:
   - text_analysis_queue 크기
   - image_analysis_queue 크기

2. 처리 시간:
   - 배치 처리 평균 시간
   - FastAPI 응답 시간
   - 전체 요청-응답 시간

3. 에러율:
   - FastAPI 호출 실패율
   - Socket.IO 전송 실패율
   - 비즈니스 룰 처리 실패율

4. 사용자 경험:
   - 사용자별 평균 대기 시간
   - 동시 접속자 수
   - 초당 요청 수 (RPS)
```

### 알림 임계값 설정
```
🔴 Critical: 큐 길이 > 100개
🟡 Warning: 큐 길이 > 50개
🟢 Normal: 큐 길이 < 20개

🔴 Critical: 평균 응답 시간 > 30초
🟡 Warning: 평균 응답 시간 > 10초
🟢 Normal: 평균 응답 시간 < 5초
```

이 시나리오를 통해 개발팀은 **실제 운영 상황**에서 시스템이 어떻게 동작하는지 명확히 이해할 수 있습니다!