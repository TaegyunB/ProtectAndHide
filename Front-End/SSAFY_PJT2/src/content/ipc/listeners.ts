// src/content/ipc/listeners.ts
import type { IpcEnvelope, DecisionsIndexPayload } from "../../types/realtime";
import { IPC_TOPICS } from "./events";
import { applyDecisions } from "../text/applyDecisions";

export function registerContentListeners(port: chrome.runtime.Port) {
  port.onMessage.addListener((raw: unknown) => {
    const msg = raw as IpcEnvelope & { tabId?: number };
    if (!msg || typeof msg !== "object" || typeof (msg as any).topic !== "string") return;

    switch (msg.topic) {
      case IPC_TOPICS.DECISIONS: {
        const payload = msg.data as any;

        // 1) 서버가 에러 ACK 형태로 줄 수도 있음
        if (isErrorAck(payload)) {
          console.warn("[CONTENT] decisions error ACK:", payload);
          break;
        }

        // 2) 정상 페이로드인지 확인
        if (!isIndexPayload(payload)) {
          console.warn("[CONTENT] DECISIONS expects DecisionsIndexPayload. Got:", payload);
          break;
        }

        // 3) 요약 로그
        const count = Array.isArray(payload.results) ? payload.results.length : 0;
        console.log("[CONTENT] decisions received", {
          results: count,
          processedAt: (payload as any).processedAt,
          processingTime: (payload as any).processingTime,
        });

        // 4) 적용은 안전하게
        try {
          // DOM 조작이므로 다음 프레임에 태움(깜빡임/동기 블로킹 최소화)
          requestAnimationFrame(() => {
            applyDecisions(payload as DecisionsIndexPayload);
            console.log("[CONTENT] decisions applied");
          });
        } catch (e) {
          console.error("[CONTENT] applyDecisions failed:", e);
        }
        break;
      }

      case IPC_TOPICS.PONG:
        console.log("[CONTENT] pong:", msg.data);
        break;

      case IPC_TOPICS.CONFIG:
        console.log("[CONTENT] config (ignored):", msg.data);
        break;

      default:
        // no-op
        break;
    }
  });
}

function isIndexPayload(x: any): x is DecisionsIndexPayload {
  return !!x && Array.isArray(x.results);
}

function isErrorAck(x: any): boolean {
  // 백엔드 에러 ACK 예: { success:false, errorCode:..., message:... }
  return !!x && x.success === false;
}
