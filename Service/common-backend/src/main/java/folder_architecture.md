```
main
└─ java
└─ backend
└─ SSAFY_PTJ2
├─ domain
│   ├─ common
│   └─ ... (도메인별 엔티티, 서비스 등)
│
├─ infrastructure      // 외부 시스템 연동
│   ├─ websocket       // (1) ws, socket.io 등 확장 연결
│   ├─ connector       // (3) docker container와의 연결
│   └─ monitoring      // (4) 모니터링 담당
│
├─ application        // 서비스 계층, 유스케이스
│
├─ adapter            // 외부에서 들어오는 요청 처리 (Controller, DTO 등)
│
├─ util               // (2) 데이터 정제화, 공통 유틸
│
└─ global             // 전역 설정, 예외처리, Security 등
```
```
익스텐션(socket.io)
       ↓
[Adapter/api/socketio] MessageSocketHandler
       ↓
[Application] MessageApplicationService
       ↓
[Domain] MessageService (정제/검증)
       ↓
[Infrastructure/connector] DockerMessageClient (외부 컨테이너 송신)
       ↓
FastAPI Docker Container (HTTP)
```
Adapter: "들어오는 이벤트 처리"

Application: "유즈케이스 흐름"

Domain: "비즈니스 규칙"

Infrastructure: "외부 시스템 연결"