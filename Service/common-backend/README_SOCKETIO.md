# Socket.IO & FastAPI 통신 구조

## 개요
이 프로젝트는 Socket.IO를 통한 익스텐션과의 실시간 통신과 HTTP를 통한 FastAPI Docker 컨테이너와의 통신을 지원합니다.

## 아키텍처

```
익스텐션 (Socket.IO)
    ↓
MessageSocketHandler (Adapter) // 공사중. gpt가 만든거라 검증필요
    ↓
MessageApplicationService (Application)// 공사중. gpt가 만든거라 검증필요
    ↓
MessageService (Domain)// 공사중. gpt가 만든거라 검증필요
    ↓
DockerMessageClient (Infrastructure)
    ↓
FastAPI Docker Container (HTTP)
```

## 주요 컴포넌트

### 1. Socket.IO 설정
- **SocketIOConfig**: Socket.IO 서버 설정
- **MessageSocketHandler**: Socket.IO 이벤트 핸들러

### 2. 애플리케이션 서비스
- **MessageApplicationService**: 유스케이스 흐름 관리

### 3. 도메인 서비스
- **MessageService**: 비즈니스 로직 및 검증

### 4. 인프라스트럭처
- **DockerMessageClient**: FastAPI 컨테이너와의 HTTP 통신

## Socket.IO 이벤트

### 클라이언트 → 서버
- `extension_message`: 일반 메시지 전송
- `text_filter_request`: 텍스트 필터링 요청
- `image_filter_request`: 이미지 필터링 요청

### 서버 → 클라이언트
- `connection_confirmed`: 연결 확인
- `message_processed`: 메시지 처리 완료
- `text_filter_response`: 텍스트 필터링 결과
- `image_filter_response`: 이미지 필터링 결과
- `error`: 에러 발생 시

## 메시지 형식 (MessageDto)

```json
{
  "messageId": "uuid",
  "type": "TEXT|IMAGE|GENERAL|FILTER_REQUEST|FILTER_RESPONSE",
  "content": "메시지 내용",
  "data": "Base64 인코딩된 데이터",
  "metadata": {},
  "timestamp": "2024-01-01T00:00:00",
  "senderId": "송신자ID",
  "status": "PENDING|PROCESSING|COMPLETED|FAILED",
  "errorMessage": "에러 메시지"
}
```

## FastAPI 엔드포인트

### 예상 FastAPI 엔드포인트
- `POST /api/message/process`: 일반 메시지 처리
- `POST /api/text/filter`: 텍스트 필터링
- `POST /api/image/filter`: 이미지 필터링
- `GET /health`: 컨테이너 상태 확인

## 설정

### application.yml
```yaml
socketio:
  server:
    host: localhost
    port: 9092

docker:
  fastapi:
    base-url: http://localhost:8000
```

## 사용 방법

1. **Spring Boot 애플리케이션 시작**
   ```bash
   ./gradlew bootRun
   ```

2. **Socket.IO 클라이언트 연결**
   ```javascript
   const socket = io('http://localhost:9092');

   socket.on('connect', () => {
     console.log('연결됨');
   });

   // 메시지 전송
   socket.emit('extension_message', {
     messageId: 'test-1',
     type: 'TEXT',
     content: '안녕하세요',
     senderId: 'extension-1'
   });
   ```

3. **FastAPI Docker 컨테이너 준비**
   - FastAPI 애플리케이션이 포트 8000에서 실행되어야 함
   - 위에 명시된 엔드포인트들을 구현해야 함

## 확장 가능한 구조

- 새로운 메시지 타입 추가 시: `MessageDto.MessageType`에 추가
- 새로운 이벤트 핸들러 추가 시: `MessageSocketHandler`에 리스너 추가
- 새로운 외부 서비스 연동 시: `infrastructure.connector` 패키지에 클라이언트 추가