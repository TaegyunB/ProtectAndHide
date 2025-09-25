// src/offscreen/offscreen.ts
import type { IpcEnvelope, AnalyzeTextBatch, DecisionsIndexPayload } from "../types/realtime";
import { websocket } from "./ws/socket";

declare global {
  interface Window {
    sio: SocketIOClient.Socket;
    sioPing: (note?: string) => void;
  }
}

const sio: any = websocket;

window.sio = sio;
window.sioPing = (note = "manual") => sio.emit("ping", { note, t: Date.now() });

// ---- Offscreen: maintain WS & relay batches + ping/pong ----
console.log("[OFF] loaded");

// BG(Service Worker)와 포트 연결, BG를 통해 들어오는 포트(탭별로 여러 개)와도 통신 가능
const port = chrome.runtime.connect({ name: "cv-offscreen" });
console.log("[OFF] connected to BG port");
port.postMessage({ type: "offscreen_loaded" });

// BG로 메시지 중계 (필요 시 tabId도 함께 전달해 BG가 해당 탭으로 라우팅 가능)
function relayToBG(topic: IpcEnvelope["topic"], data: unknown, tabId?: number) {
  const env: IpcEnvelope & { tabId?: number } = { topic, data };
  if (tabId != null) env.tabId = tabId;
  port.postMessage(env);
}

/**
 * reqId -> tabId 매핑
 * - content에서 올라온 배치(reqId 포함)가 어느 탭에서 온 건지 기억
 * - 서버 decisions 응답에 reqId가 그대로 오므로, 그걸로 역매핑해서 해당 탭으로만 전달
 */
const reqTab = new Map<string, number>();

// 파일 상단 적당한 위치
const DEBUG_DECISIONS = true;

function previewRanges(ranges: Array<{start:number; end:number; type?: string}>, max=3) {
  if (!Array.isArray(ranges)) return "[]";
  return ranges.slice(0, max).map(r => `[${r.start},${r.end})${r.type?"/"+r.type:""}`).join(", ") +
         (ranges.length > max ? ` …(+${ranges.length-max})` : "");
}

function logAckSummary(ack: any, tag: string) {
  if (!DEBUG_DECISIONS) return;
  try {
    const arr = Array.isArray(ack?.results) ? ack.results : [];
    console.groupCollapsed(`[OFF] ${tag} results=${arr.length}`);
    console.log("raw ack:", ack);
    for (let i = 0; i < arr.length; i++) {
      const it = arr[i];
      const ranges = Array.isArray(it.filteredIndexes) ? it.filteredIndexes : [];
      console.log(
        `#${i} elementId=${it.elementId} originalLength=${it.originalLength ?? "?"}`,
        `ranges: ${previewRanges(ranges)}`
      );
    }
    console.groupEnd();
  } catch (e) {
    console.warn("[OFF] logAckSummary error:", e);
  }
}

/** 유틸 */
const CHUNK_SIZE = 100;
const INTER_CHUNK_DELAY_MS = 12000;   // 청크 간 간격
const ACK_TIMEOUT_MS = 12000;       // 서버 처리/응답 대기 한도

function splitIntoChunks<T>(arr: T[], size: number): T[][] {
  if (size <= 0) return [arr];
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
function newReqId() {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Socket.IO emit을 Promise로 래핑 + ACK 타임아웃 */
function emitWithAck(event: string, payload: any, timeoutMs: number): Promise<any> {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      resolve({
        success: false,
        errorCode: "ACK_TIMEOUT",
        category: "네트워크",
        message: `ACK timeout after ${timeoutMs}ms`,
        timestamp: Date.now(),
      });
    }, timeoutMs);

    sio.emit(event, payload, (ack: any) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

/** 100개 청크를 순차적으로 전송 */
async function sendChunkedSequential(
  items: AnalyzeTextBatch,
  parentReqId: string,
  tabId: number
) {
  const chunks = splitIntoChunks(items, CHUNK_SIZE);
  console.log("[OFF] → server text-analysis (sequential)", {
    total: items.length, chunkSize: CHUNK_SIZE, chunks: chunks.length, parentReqId, tabId
  });

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const subReqId = newReqId();
    reqTab.set(subReqId, tabId);

    console.log("[OFF] sending chunk", { i, len: chunk.length, subReqId, tabId });

    // 백엔드 스펙: 배열만 전송
    const ack = await emitWithAck("text-analysis", chunk, ACK_TIMEOUT_MS);
    logAckSummary(ack, "ACK(decisions)");

    const tId = reqTab.get(subReqId);
    const resultCount = Array.isArray(ack?.results) ? ack.results.length : 0;
    console.log("[OFF] ACK(decisions) ← server", {
      parentReqId, subReqId, chunkIndex: i, chunkItems: chunk.length,
      results: resultCount, tabId: tId, error: ack?.success === false ? ack : undefined
    });

    // 그대로 콘텐츠로 릴레이 (성공/실패 모두)
    relayToBG("OFFSCREEN:DECISIONS", ack, tId);
    reqTab.delete(subReqId);

    // 다음 청크 전, 살짝 쉼
    if (i < chunks.length - 1 && INTER_CHUNK_DELAY_MS > 0) {
      await new Promise(r => setTimeout(r, INTER_CHUNK_DELAY_MS));
    }
  }
}

// ---------- Socket.IO wiring (emit/on) ----------
sio.on("connect", () => {
  const id = sio.id || sio.io?.engine?.id || "(no-id)"; // v2에서 id 접근 안전화
  console.log("[OFF] Socket.IO connected", id);
});

sio.on("connect_error", (err: any) => {
  console.error("[OFF] socket connect_error:", err?.message || err);
});

// 타입 경고 피하려고 as any
(sio as any).on("reconnect", (n: number) => {
  console.log("[OFF] socket reconnect attempt:", n);
});

// 서버 → 오프스크린 → BG
sio.on("pong", (d: any) => {
  console.log("[OFF] PONG", d);
  relayToBG("OFFSCREEN:PONG", d);
});

sio.on("config", (cfg: any) => relayToBG("OFFSCREEN:CONFIG", cfg));

// ---- Listen BG (from content) ----
port.onMessage.addListener((msg: IpcEnvelope & { tabId?: number }) => {
  if (msg.topic !== "CONTENT:TEXT_BATCH") return;

  const d: any = msg.data;
  const items: AnalyzeTextBatch = Array.isArray(d) ? d : (d?.items ?? []);
  const parentReqId: string = (msg as any).reqId ?? d?.reqId ?? newReqId();
  const tabId = msg.tabId ?? -1;

  reqTab.set(parentReqId, tabId);

  // **여기서 순차 전송만 호출** (병렬 for 루프 없앰)
  sendChunkedSequential(items, parentReqId, tabId)
    .catch(err => {
      console.error("[OFF] sequential send failed", err);
      relayToBG("OFFSCREEN:DECISIONS", {
        success: false,
        errorCode: "CLIENT_SEND_ERROR",
        category: "클라이언트",
        message: String(err?.message || err),
        timestamp: Date.now(),
      }, tabId);
    })
    .finally(() => {
      reqTab.delete(parentReqId);
    });
})

sio.on("decisions", (payload: (DecisionsIndexPayload & { reqId?: string }) | any) => {
  const r = payload?.reqId as string | undefined;
  const tId = r && reqTab.has(r) ? reqTab.get(r)! : undefined;
  const resultCount = Array.isArray(payload?.results) ? payload.results.length : 0;

  console.log("[OFF] decisions ← server", { reqId: r, results: resultCount, tabId: tId });
  if (r) reqTab.delete(r); // 최종 처리로 간주하고 정리
  
  logAckSummary(payload, "PUSH(decisions)");
  relayToBG("OFFSCREEN:DECISIONS", payload, tId);
});


// 필요하면 호출해서 핑 보낼 수 있음
export function ping() {
  sio.emit("ping", { t: Date.now() });
}

// 포트 끊김 대비
port.onDisconnect.addListener(() => {
  console.warn("[OFF] BG port disconnected");
});
