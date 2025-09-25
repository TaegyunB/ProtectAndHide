// src/offscreen/offscreen.ts
import type {
  IpcEnvelope,
  TextBatchPayload,
  DecisionsPayload,
} from '../types/realtime';
import { websocket } from './ws/socket';

// import { IPC_TOPICS } from "../content/ipc/events";
// import { WS_TOPICS } from "./ws/events";
// import { handleServerMessage } from "./ws/handlers";

declare global {
  interface Window {
    sio: SocketIOClient.Socket;
    sioPing: (note?: string) => void;
  }
}

const sio: any = websocket;

window.sio = sio;
window.sioPing = (note = 'manual') => sio.emit('ping', { note, t: Date.now() });

// ---- Offscreen: maintain WS & relay batches + ping/pong ----
console.log('[OFF] loaded');

// BG(Service Worker)와 포트 연결, BG를 통해 들어오는 포트(탭별로 여러 개)와도 통신 가능
const port = chrome.runtime.connect({ name: 'cv-offscreen' });
console.log('[OFF] connected to BG port');
port.postMessage({ type: 'offscreen_loaded' });

// BG로 메시지 중계 (필요 시 tabId도 함께 전달해 BG가 해당 탭으로 라우팅 가능)
function relayToBG(topic: IpcEnvelope['topic'], data: unknown, tabId?: number) {
  const env: IpcEnvelope = { topic, data };
  if (tabId != null) (env as any).tabId = tabId;
  port.postMessage(env);
}

/**
 * reqId -> tabId 매핑
 * - content에서 올라온 배치(reqId 포함)가 어느 탭에서 온 건지 기억
 * - 서버 decisions 응답에 reqId가 그대로 오므로, 그걸로 역매핑해서 해당 탭으로만 전달
 */
const reqTab = new Map<string, number>();

// ---------- Socket.IO wiring (emit/on) ----------
sio.on('connect', () => {
  const id = sio.id || sio.io?.engine?.id || '(no-id)'; // v2에서 id 접근 안전화
  console.log('[OFF] Socket.IO connected', id);
});

sio.on('connect_error', (err: any) => {
  console.error('[OFF] socket connect_error:', err?.message || err);
});

// 타입 경고 피하려고 as any
(sio as any).on('reconnect', (n: number) => {
  console.log('[OFF] socket reconnect attempt:', n);
});

// 서버 → 오프스크린 → BG
sio.on('pong', (d: any) => {
  console.log('[OFF] PONG', d);
  relayToBG('OFFSCREEN:PONG', d);
});
sio.on('config', (cfg: any) => relayToBG('OFFSCREEN:CONFIG', cfg));
sio.on('decisions', (payload: DecisionsPayload & { reqId?: string }) => {
  let tabId: number | undefined;
  if (payload?.reqId && reqTab.has(payload.reqId)) {
    tabId = reqTab.get(payload.reqId);
    reqTab.delete(payload.reqId);
  }
  console.log(
    `[OFF] decisions 수신: targets=${payload?.targets?.length ?? 0} reqId=${
      payload?.reqId
    }`,
  );
  relayToBG('OFFSCREEN:DECISIONS', payload, tabId);
});

// BG(=content에서 올라온 배치) → 서버로 전달
port.onMessage.addListener((msg: IpcEnvelope & { tabId?: number }) => {
  if (msg.topic === 'CONTENT:TEXT_BATCH') {
    const batch = msg.data as TextBatchPayload;
    if (msg.tabId != null && batch?.reqId) {
      reqTab.set(batch.reqId, msg.tabId);
    }
    websocket.emit('analyze_text', batch); // ← 여기서 socket.emit 사용
  }
});

// 필요하면 호출해서 핑 보낼 수 있음
export function ping() {
  websocket.emit('ping', { t: Date.now() });
}

// 포트 끊김 대비
port.onDisconnect.addListener(() => {
  console.warn('[OFF] BG port disconnected');
});
