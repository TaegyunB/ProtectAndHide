
// src/offscreen/ws/socket.ts
import { io, Socket } from "socket.io-client";
import { SOCKET_IO_BASE, SOCKET_IO_PATH } from "../../types/api";

function resolveBase(base?: string): string {
  // 기본값 및 끝 슬래시 제거
  let b = (base || "").replace(/\/+$/, "") || "http://127.0.0.1:8000";
  // 확장환경에서 chrome-extension:// 로 들어오면 강제 로컬 백엔드로
  if (b.startsWith("chrome-extension://") || b === "" || b === "/") {
    b = "http://127.0.0.1:8000";
  }
  return b;
}

// 🔧 여기서 실제 사용할 BASE를 만들고,
const BASE = resolveBase(SOCKET_IO_BASE);

// 참고용 로그
console.log("[OFF] SOCKET_IO_BASE =", SOCKET_IO_BASE, "→ using", BASE, "path", SOCKET_IO_PATH);

// ✅ 그리고 io()에는 BASE를 넣는다!
export const socket: Socket = io(BASE, {
  path: SOCKET_IO_PATH || "/ws/socket.io", // asgi.py의 socketio_path와 동일해야 함
  transports: ["websocket"],               // 폴링 방지
  withCredentials: false,                  // 확장환경에선 보통 false
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 500,
  reconnectionDelayMax: 5000,
});

// (선택) 디버그용
if (typeof window !== "undefined") {
  (window as any).sio = socket;
}

