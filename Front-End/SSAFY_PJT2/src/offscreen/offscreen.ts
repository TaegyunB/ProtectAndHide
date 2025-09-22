// src/offscreen/offscreen.ts
import type { IpcEnvelope,TextBatchPayload, DecisionsPayload } from "../types/realtime";
import { websocket } from "./ws/socket";

// import { IPC_TOPICS } from "../content/ipc/events";
// import { WS_TOPICS } from "./ws/events";
// import { handleServerMessage } from "./ws/handlers";


// offscreen.ts

function byteSizeOf(obj: any) {
  try { return new Blob([JSON.stringify(obj)]).size; }
  catch { return JSON.stringify(obj).length; }
}

const MAX_TEXT_LEN = 10_000;        // 서버 기본과 맞춤
const MAX_CHUNK_BYTES = 300_000;    // 300KB 근처로 안전하게

function chunkItems(items: any[]) {
  const chunks: any[][] = [];
  let buf: any[] = [];
  let bytes = 0;

  for (const raw of items) {
    const trimmed = { ...raw, text: (raw?.text || "").slice(0, MAX_TEXT_LEN) };
    const addBytes = byteSizeOf({ items: [trimmed] });

    if (bytes + addBytes > MAX_CHUNK_BYTES && buf.length) {
      chunks.push(buf);
      buf = [];
      bytes = 0;
    }
    buf.push(trimmed);
    bytes += addBytes;
  }
  if (buf.length) chunks.push(buf);
  return chunks;
}



declare global {
  interface Window {
    sio: import("socket.io-client").Socket;
    sioPing: (note?: string) => void;
  }
}

window.sio = websocket;
window.sioPing = (note = "manual") => websocket.emit("ping", { note, t: Date.now() });
// websocket.on("pong", (d) => console.log("[OFF] PONG", d));

// ---- Offscreen: maintain WS & relay batches + ping/pong ----
console.log("[OFF] loaded");

// BG(Service Worker)와 포트 연결, BG를 통해 들어오는 포트(탭별로 여러 개)와도 통신 가능
const port = chrome.runtime.connect({ name: "cv-offscreen" });
console.log("[OFF] connected to BG port");
port.postMessage({ type: "offscreen_loaded" });

// BG로 메시지 중계 (필요 시 tabId도 함께 전달해 BG가 해당 탭으로 라우팅 가능)
function relayToBG(topic: IpcEnvelope["topic"], data: unknown, tabId?: number) {
  const env: IpcEnvelope = { topic, data };
  if (tabId != null) (env as any).tabId = tabId;
  port.postMessage(env);
}

/**
 * reqId -> tabId 매핑
 * - content에서 올라온 배치(reqId 포함)가 어느 탭에서 온 건지 기억
 * - 서버 decisions 응답에 reqId가 그대로 오므로, 그걸로 역매핑해서 해당 탭으로만 전달
 */
// const reqTab = new Map<string, number>();

// ---------- Socket.IO wiring (emit/on) ----------
websocket.on("connect", () => {
  console.log("[OFF] Socket.IO connected", websocket.id);
});
websocket.on("connect_error", (err) => {
  console.error("[OFF] socket connect_error:", err?.message || err);
});
websocket.on("reconnect", (n) => {
  console.log("[OFF] socket reconnect attempt:", n);
});

// 서버 → 오프스크린 → BG
websocket.on("pong", (d: any) => {
  console.log("[OFF] PONG", d);
  relayToBG("OFFSCREEN:PONG", d);
});
websocket.on("config", (cfg: any) => {
  relayToBG("OFFSCREEN:CONFIG", cfg);
});

type Track = { tabId: number; expected: number; got: number };
const reqTrack = new Map<string, Track>();

websocket.on("decisions", (payload: DecisionsPayload & { reqId?: string }) => {
  let tabId: number | undefined = undefined;

  if (payload?.reqId && reqTrack.has(payload.reqId)) {
    const t = reqTrack.get(payload.reqId)!;
    tabId = t.tabId;
    t.got += 1;
    if (t.got >= t.expected) {
      reqTrack.delete(payload.reqId); // 모든 파트 처리 완료 후 정리
    } else {
      reqTrack.set(payload.reqId, t); // 아직 남음
    }
  }

  console.log(`[OFF] decisions 수신: targets=${payload?.targets?.length ?? 0} reqId=${payload?.reqId}`);
  relayToBG("OFFSCREEN:DECISIONS", payload, tabId);
});

// BG(=content에서 올라온 배치) → 서버로 전달

// BG(=content에서 올라온 배치) → 서버로 전달
port.onMessage.addListener((msg: IpcEnvelope & { tabId?: number }) => {
  if (msg.topic !== "CONTENT:TEXT_BATCH") return;

  const batch = msg.data as TextBatchPayload;
  const items = batch.items ?? [];
  if (!items.length) return;

  // 1) 쪼개기
  const chunks = chunkItems(items);
  const expected = Math.max(1, chunks.length);

  // 2) 전송 전에 reqId→탭 매핑 등록 (레이스 방지)
  if (msg.tabId != null && batch.reqId) {
    reqTrack.set(batch.reqId, { tabId: msg.tabId, expected, got: 0 });
  }

  console.log(
    `[OFF] batching reqId=${batch.reqId} items=${items.length} chunks=${expected}`
  );

  // 3) 각 파트 전송 (한 번만!)
  for (let i = 0; i < chunks.length; i++) {
    const part = { ...batch, items: chunks[i], partIndex: i, partTotal: expected };
    console.log(
      `[OFF] → analyze_text emit: part ${i + 1}/${expected}, items=${chunks[i].length}`
    );
    // ACK 콜백으로 서버가 받은 걸 확인
    websocket.emit("analyze_text", part, (ack: any) => {
      console.log("[OFF] analyze_text ACK:", i, ack);
    });
  }
});


// port.onMessage.addListener((msg: IpcEnvelope & { tabId?: number }) => {
//   if (msg.topic === "CONTENT:TEXT_BATCH") {

//     const batch = msg.data as TextBatchPayload;
//     const items = batch.items ?? [];
//     console.log(`[OFF] batching items=${batch.items?.length ?? 0} reqId=${batch.reqId}`);
    
//     if (!items.length) return;

//     const chunks = chunkItems(batch.items ?? []);
//     for (let i = 0; i < chunks.length; i++) {
//       const part = { ...batch, items: chunks[i], partIndex: i, partTotal: chunks.length };
//       console.log(`[OFF] → analyze_text emit: part ${i+1}/${chunks.length}, items=${chunks[i].length}`);
//       websocket.emit("analyze_text", part);
//     }
    
//     if (msg.tabId != null && batch?.reqId) {
//       reqTrack.set(batch.reqId, { tabId: msg.tabId, expected: Math.max(1, chunks.length), got: 0 });
//     }

//       for (let i = 0; i < chunks.length; i++) {
//     const part = { ...batch, items: chunks[i], partIndex: i, partTotal: chunks.length };
//     console.log(`[OFF] → analyze_text emit: part ${i + 1}/${chunks.length}, items=${chunks[i].length}`);
//     }

//   }
// });

// 필요하면 호출해서 핑 보낼 수 있음
export function ping() {
  websocket.emit("ping", { t: Date.now() });
}

// 포트 끊김 대비
port.onDisconnect.addListener(() => {
  console.warn("[OFF] BG port disconnected");
});