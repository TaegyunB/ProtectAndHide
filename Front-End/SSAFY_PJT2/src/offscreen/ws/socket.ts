// import { io, Socket } from "socket.io-client";

// import { wsUrl } from "../../types/api";


// export const websocket: Socket = io(wsUrl, {
//   path: "/ws/socket.io",       // 서버와 반드시 일치
//   transports: ["websocket"],   // 폴링 방지
//   reconnection: true,
//   reconnectionAttempts: Infinity,
//   reconnectionDelay: 500,
//   reconnectionDelayMax: 5000,
// });

import { io, Socket } from "socket.io-client";
// ✅ 상대경로로, 확실히 이 파일에서 가져오자 (alias 쓰다 틀어지는 것 방지)

import { SOCKET_IO_BASE, SOCKET_IO_PATH } from "../../types/api";

function resolveBase(base: string | undefined): string {
  // 기본값
  let b = (base || "").replace(/\/+$/, "") || "http://127.0.0.1:8000";
  // 혹시 빌드가 꼬여서 chrome-extension:// 로 들어오면 강제 고정
  if (b.startsWith("chrome-extension://") || b === "" || b === "/") {
    b = "http://127.0.0.1:8000";
  }
  return b;
}

const BASE = resolveBase(SOCKET_IO_BASE);

console.log("[OFF] SOCKET_IO_BASE =", SOCKET_IO_BASE, "→ using", BASE, "path", SOCKET_IO_PATH);

export const websocket: Socket = io(BASE, {
  path: SOCKET_IO_PATH ?? "/ws/socket.io",
  transports: ["websocket"],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 500,
  reconnectionDelayMax: 5000,
});





// type Listener = (msg: WsEnvelope) => void;

// export class WSClient {
//   private ws: WebSocket | null = null;
//   private url: string;
//   private q: string[] = [];
//   private listeners: Listener[] = [];
//   private retry = 0;
//   private timer?: number;

//   constructor(url = `${wsUrl}/test/`) { this.url = url; }

//   on(cb: Listener) { this.listeners.push(cb); }
//   off(cb: Listener) { this.listeners = this.listeners.filter(l => l !== cb); }

//   connect() {
//     if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
//     this.ws = new WebSocket(this.url);
//     this.ws.onopen = () => {
//       this.retry = 0;
//       while (this.q.length) this.ws!.send(this.q.shift()!);
//       this.pingLoop();
//     };
//     this.ws.onmessage = (ev) => {
//       try {
//         const data = JSON.parse(ev.data) as WsEnvelope;
//         this.listeners.forEach(l => l(data));
//       } catch {}
//     };
//     this.ws.onclose = () => {
//       this.stopPing();
//       this.scheduleReconnect();
//     };
//     this.ws.onerror = () => {
//       this.stopPing();
//       this.ws?.close();
//     };
//   }

//   private scheduleReconnect() {
//     const delay = Math.min(1000 * Math.pow(2, this.retry++), 10000);
//     this.timer = setTimeout(() => this.connect(), delay) as unknown as number;
//   }

//   private pingLoop() {
//     this.timer = setInterval(() => {
//       this.send({ type: "ping", payload: { t: Date.now() } });
//     }, 15000) as unknown as number;
//   }
//   private stopPing() { if (this.timer) clearInterval(this.timer as unknown as number); }

//   send<T = unknown>(obj: WsEnvelope<WsTopic, T>) {
//     const s = JSON.stringify(obj);
//     if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(s);
//     else this.q.push(s);
//   }
// }
