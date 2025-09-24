// src/offscreen/offscreen.ts
import type { IpcEnvelope, ImageBatchPayload, ImageDecisionPayload, TextAnalysisRequest, TextAnalysisResponse,
} from "../types/realtime";
import { IPC_TOPICS } from "../content/ipc/events";
import { websocket } from "./ws/socket";

// ===== window.sio 디버그 =====
declare global {
  interface Window {
    sio: SocketIOClient.Socket;
    sioPing: (note?: string) => void;
  }
}

const sio: any = websocket;

window.sio = sio;
window.sioPing = (note = "manual") => sio.emit("ping", { note, t: Date.now() });

// ---- Offscreen 시작 ----
console.log("[OFF] loaded");

// BG(Service Worker) 포트 연결
const bgPort = chrome.runtime.connect({ name: "cv-offscreen" });
console.log("[OFF] connected to BG port");
bgPort.postMessage({ type: "offscreen_loaded" });

// BG로 메시지 중계
function relayToBG<T = unknown>(topic: string, data: T, tabId?: number) {
  const env: IpcEnvelope = { topic: topic as any, data };
  if (tabId != null) (env as any).tabId = tabId;
  bgPort.postMessage(env);
}

// ---------- Socket.IO wiring ----------
sio.on("connect", () => {
  const id = (sio as any).id || sio.io?.engine?.id || "(no-id)";
  console.log("[OFF] Socket.IO connected", id);
});

sio.on("connect_error", (err: any) => {
  console.error("[OFF] socket connect_error:", err?.message || err);
});

(sio as any).on?.("reconnect_attempt", (n: number) => {
  console.warn("[OFF] socket reconnect_attempt:", n);
});
(sio as any).on?.("reconnect", (n: number) => {
  console.log("[OFF] socket reconnect:", n);
});

// 서버 → BG
sio.on("pong", (d: any) => {
  console.log("[OFF] PONG", d);
  relayToBG("OFFSCREEN:PONG", d);
});
sio.on("config", (cfg: any) => relayToBG("OFFSCREEN:CONFIG", cfg));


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


// ---------- BG → 서버 ----------
bgPort.onMessage.addListener((msg: IpcEnvelope & { tabId?: number }) => {
  if (!msg || typeof msg.topic !== "string") return;

  switch (msg.topic) {
    case IPC_TOPICS.TEXT_BATCH: {
      const payload = msg.data as TextAnalysisRequest;
      const reqId = (payload as any)?.reqId as string | undefined;
      if (msg.tabId != null && reqId) {
        reqTrack.set(reqId, { tabId: msg.tabId, expected: 1, got: 0 });
      }

      console.log("[OFF] → text-analysis", {
        count: payload?.items?.length ?? 0,
        reqId,
        tabId: msg.tabId,
      });

      console.log("[OFF] → text-analysis PAYLOAD", {
        count: payload?.items?.length ?? 0,
        approxBytes: (() => { try { return new Blob([JSON.stringify(payload)]).size } catch { return 0 } })(),
        firstItem: payload?.items?.[0],          // ← 첫 원소 미리보기
        sample3: payload?.items?.slice(0, 3),    // ← 앞 3개 확인
      });

      sio.emit("text-analysis", payload);
      break;
    }

    case IPC_TOPICS.IMAGE_BATCH: {
      const payload = msg.data as ImageBatchPayload;
      console.log("[OFF] → image-analysis emit:", {
        count: Array.isArray(payload?.images) ? payload.images.length : 0,
      });
      sio.emit("image-analysis", payload);
      break;
    }
  }
});

// ---------- 서버 → BG ----------
sio.on("text-analysis:result", (data: TextAnalysisResponse & { reqId?: string }) => {
  const total = data?.results?.length ?? 0;
  const preview = (data?.results ?? []).slice(0, 5).map(r => r.elementId);
  const tabId = pickTabIdFromReqId(data?.reqId);

  console.log("[OFF] ← text-analysis:result", {
    total,
    preview,
    reqId: data?.reqId,
    tabId,
  });

  console.log("[OFF] ← text-analysis:result RAW", data); // 추가

  try {
  if (Array.isArray((data as any)?.results)) {
    console.groupCollapsed("[OFF] text-analysis:result items");
    (data as any).results.forEach((r: any, i: number) => {
      const ranges = Array.isArray(r.filteredIndexes) ? r.filteredIndexes.map((x: any) => ({
        start: x.start, end: x.end, matchText: x.matchText
      })) : [];
      console.log(`[OFF]   #${i}`, {
        elementId: r.elementId,
        originalLength: r.originalLength,
        rangesCount: ranges.length,
        ranges,
        processedAt: r.processedAt,
        processingTime: r.processingTime,
      });
    });
    console.groupEnd();
  }
} catch (e) {
  console.warn("[OFF] item logging failed:", e);
}

  relayToBG(IPC_TOPICS.DECISIONS, data, tabId);
});

sio.on("image-analysis:result", (data: ImageDecisionPayload & { reqId?: string }) => {
  console.log("[OFF] ← image-analysis:result", {
    total: Array.isArray((data as any)?.results) ? (data as any).results.length : 0,
  });
  relayToBG(IPC_TOPICS.IMAGE_RESULTS, data);
});

// ---- 유틸 ----
export function ping() {
  sio.emit("ping", { t: Date.now() });
}

bgPort.onDisconnect.addListener(() => {
  console.warn("[OFF] BG port disconnected");
});


(sio as any).onAny?.((event: string, ...args: any[]) => {
  console.log("[OFF] onAny:", event, args?.[0]?.reqId, args?.[0]);
});
