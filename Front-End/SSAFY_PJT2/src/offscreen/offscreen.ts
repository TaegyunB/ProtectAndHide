// src/offscreen/offscreen.ts
import type { IpcEnvelope, ImageBatchPayload, ImageDecisionPayload, TextAnalysisRequest, TextAnalysisResponse,
} from "../types/realtime";
import { IPC_TOPICS } from "../content/ipc/events";
import { socket } from "./ws/socket";

// ===== window.sio 디버그 =====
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

// BG로 메시지 중계 (tabId 선택적 포함)
function relayToBG<T = unknown>(topic: string, data: T, tabId?: number) {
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

// 서버 → 오프스크린 → BG (기초 이벤트)
socket.on("pong", (d: any) => {
  console.log("[OFF] PONG", d);
  relayToBG("OFFSCREEN:PONG", d);
});
socket.on("config", (cfg: any) => {
  relayToBG("OFFSCREEN:CONFIG", cfg);
});

// ---------- reqId → tabId 매핑 ----------
type Track = { tabId: number; expected: number; got: number };
const reqTrack = new Map<string, Track>();

function pickTabIdFromReqId(reqId?: string): number | undefined {
  if (!reqId) return undefined;
  const t = reqTrack.get(reqId);
  if (!t) return undefined;
  t.got += 1;
  if (t.got >= t.expected) reqTrack.delete(reqId);
  else reqTrack.set(reqId, t);
  return t.tabId;
}

// ---------- BG → 서버 라우팅 ----------
bgPort.onMessage.addListener((msg: IpcEnvelope & { tabId?: number }) => {
  if (!msg || typeof msg.topic !== "string") return;

  switch (msg.topic) {
    // 텍스트 배치: 최신 루트 (CONTENT → BG → OFFSCREEN → socket "text-analysis")
    case IPC_TOPICS.TEXT_BATCH: {
      const payload = msg.data as TextAnalysisRequest;
      const count = payload?.items?.length ?? 0;

      // reqId 매핑(탭 라우팅을 위해)
      const reqId = (payload as any)?.reqId as string | undefined;
      if (msg.tabId != null && reqId) {
        reqTrack.set(reqId, { tabId: msg.tabId, expected: 1, got: 0 });
      }

      const bytes = new Blob([JSON.stringify(payload)]).size;
      const preview = (payload?.items ?? []).slice(0, 5).map(i => i.elementId);
      console.log("[OFF] → text-analysis", { count, bytes, preview, reqId, tabId: msg.tabId });

      socket.emit("text-analysis", payload);
      break;
    }

    // 이미지 배치: 기존 루트 유지 (CONTENT → BG → OFFSCREEN → socket "image-analysis")
    case IPC_TOPICS.IMAGE_BATCH: {
      const payload = msg.data as ImageBatchPayload;
      const count = Array.isArray(payload?.images) ? payload.images.length : 0;
      console.log("[OFF] → image-analysis emit:", { count });
      socket.emit("image-analysis", payload);
      break;
    }

    default:
      // 무시
      break;
  }
});

// ---------- 서버 → BG 반송(오프스크린은 라우터 역할만) ----------

// 텍스트 결과
socket.on("text-analysis:result", (data: TextAnalysisResponse & { reqId?: string }) => {
  const total = data?.results?.length ?? 0;
  const preview = (data?.results ?? []).slice(0, 5).map(r => r.elementId);
  const tabId = pickTabIdFromReqId(data?.reqId);

  console.log("[OFF] ← text-analysis:result",
    { total, batchMs: data?.processingTime, preview, at: data?.processedAt, reqId: data?.reqId, tabId });

  // BG로 보내서 BG가 해당 탭 content로 라우팅
  relayToBG(IPC_TOPICS.DECISIONS, data, tabId);
});

// 이미지 결과
socket.on("image-analysis:result", (data: ImageDecisionPayload & { reqId?: string }) => {
  const total = Array.isArray((data as any)?.results) ? (data as any).results.length : 0;
  console.log("[OFF] ← image-analysis:result", { total });

  // 이미지도 BG로 중계 (탭 라우팅 일관성)
  relayToBG(IPC_TOPICS.IMAGE_RESULTS, data);
});

// ---- 정리/유틸 ----
export function ping() {
  socket.emit("ping", { t: Date.now() });
}

bgPort.onDisconnect.addListener(() => {
  console.warn("[OFF] BG port disconnected");
});

// Content 쪽 직접 onConnect는 쓰지 않음 (BG가 라우팅 총괄)

