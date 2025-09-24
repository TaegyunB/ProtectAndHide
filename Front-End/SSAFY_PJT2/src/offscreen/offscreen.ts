// src/offscreen/offscreen.ts
import type { IpcEnvelope, TextBatchPayload, DecisionsPayload } from "../types/realtime";
import { IPC_TOPICS } from "../content/ipc/events";
import type { ImageBatchPayload, ImageDecisionPayload } from "../types/realtime";
import { socket } from "./ws/socket";
import type { IpcTopic } from "../types/realtime";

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

// ---- Global 디버그용 ----
declare global {
  interface Window {
    sio: import("socket.io-client").Socket;
    sioPing: (note?: string) => void;
  }
}
window.sio = socket;
window.sioPing = (note = "manual") => socket.emit("ping", { note, t: Date.now() });

// ---- Offscreen 시작 ----
console.log("[OFF] loaded");

// BG(Service Worker) 포트 연결
const bgPort = chrome.runtime.connect({ name: "cv-offscreen" });
console.log("[OFF] connected to BG port");
bgPort.postMessage({ type: "offscreen_loaded" });

// BG로 메시지 중계
function relayToBG(topic: string, data: unknown, tabId?: number) {
  const env: IpcEnvelope = { topic: topic as any, data };
  if (tabId != null) (env as any).tabId = tabId;
  bgPort.postMessage(env);
}

// ---------- Socket.IO wiring ----------
socket.on("connect", () => {
  console.log("[OFF] Socket.IO connected", socket.id);
});
socket.on("connect_error", (err) => {
  console.error("[OFF] socket connect_error:", err?.message || err);
});
socket.on("reconnect_attempt", (n) => {
  console.warn("[OFF] socket reconnect_attempt:", n);
});
socket.on("reconnect", (n) => {
  console.log("[OFF] socket reconnect:", n);
});

// 서버 → 오프스크린 → BG
socket.on("pong", (d: any) => {
  console.log("[OFF] PONG", d);
  relayToBG("OFFSCREEN:PONG", d);
});
socket.on("config", (cfg: any) => {
  relayToBG("OFFSCREEN:CONFIG", cfg);
});

// ---------- 텍스트 배치 라우팅 ----------
type Track = { tabId: number; expected: number; got: number };
const reqTrack = new Map<string, Track>();

socket.on("decisions", (payload: DecisionsPayload & { reqId?: string }) => {
  let tabId: number | undefined = undefined;

  if (payload?.reqId && reqTrack.has(payload.reqId)) {
    const t = reqTrack.get(payload.reqId)!;
    tabId = t.tabId;
    t.got += 1;
    if (t.got >= t.expected) {
      reqTrack.delete(payload.reqId);
    } else {
      reqTrack.set(payload.reqId, t);
    }
  }

  console.log(
    `[OFF] decisions 수신: targets=${payload?.targets?.length ?? 0} reqId=${payload?.reqId} tabId=${tabId}`
  );
  relayToBG("OFFSCREEN:DECISIONS", payload, tabId);
});

// BG → 서버 (TEXT_BATCH)
bgPort.onMessage.addListener((msg: IpcEnvelope & { tabId?: number }) => {
  if (msg.topic !== "CONTENT:TEXT_BATCH") return;

  const batch = msg.data as TextBatchPayload;
  const items = batch.items ?? [];
  if (!items.length) return;

  const chunks = chunkItems(items);
  const expected = Math.max(1, chunks.length);

  if (msg.tabId != null && batch.reqId) {
    reqTrack.set(batch.reqId, { tabId: msg.tabId, expected, got: 0 });
  }

  console.log(
    `[OFF] batching reqId=${batch.reqId} items=${items.length} chunks=${expected} tabId=${msg.tabId}`
  );

  for (let i = 0; i < chunks.length; i++) {
    const part = { ...batch, items: chunks[i], partIndex: i, partTotal: expected };
    console.log(
      `[OFF] → analyze_text emit: part ${i + 1}/${expected}, items=${chunks[i].length}`
    );
    socket.emit("analyze_text", part, (ack: any) => {
      console.log("[OFF] analyze_text ACK:", i, ack);
    });
  }
});

// 필요시 핑 함수 export
export function ping() {
  socket.emit("ping", { t: Date.now() });
}

// BG 포트 끊김 대비
bgPort.onDisconnect.addListener(() => {
  console.warn("[OFF] BG port disconnected");
});

// ---------- Content ↔ Offscreen ----------
chrome.runtime.onConnect.addListener((contentPort) => {
  if (contentPort.name !== "cv-content") return;

  contentPort.onMessage.addListener((raw: IpcEnvelope<IpcTopic, unknown>) => {
    if (!raw || typeof raw.topic !== "string") return;

    if (raw.topic === IPC_TOPICS.IMAGE_BATCH) {

      const payload = raw.data as ImageBatchPayload;
      const count = Array.isArray(payload?.images) ? payload.images.length : 0;
      console.log("[OFF] → image-analysis emit (one-arg):", count, "items");

      socket.emit("image-analysis", payload);
    }
  });

  // 서버 응답: image-analysis 결과
  // socket.on("image-analysis:result", (data: ImageDecisionPayload) => {
  //   const msg: IpcEnvelope<typeof IPC_TOPICS.IMAGE_RESULTS, ImageDecisionPayload> = {
  //     topic: IPC_TOPICS.IMAGE_RESULTS,
  //     data,
  //   };
  //   try {
  //     contentPort.postMessage(msg);
  //   } catch {}
  // });

  socket.on("image-analysis:result", (data: ImageDecisionPayload) => {
  console.log("[OFF] got image-analysis:result", data);  // ← 수신 로그 추가
  const msg: IpcEnvelope<typeof IPC_TOPICS.IMAGE_RESULTS, ImageDecisionPayload> = {
    topic: IPC_TOPICS.IMAGE_RESULTS,   // ← 이 토픽 그대로 유지
    data,
  };
  try {
    contentPort.postMessage(msg);      // ← 이 포트 그대로 유지
  } catch (e) {
    console.error("[OFF] postMessage failed:", e);
  }
});


});


