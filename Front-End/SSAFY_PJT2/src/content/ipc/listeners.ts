// src/content/ipc/listeners.ts
import type { DecisionsPayload, ImageDecisionPayload } from "../../types/realtime";
import { IPC_TOPICS } from "./events";
import { applyImageDecisions } from "../imageBlur";  

export function registerContentListeners(port: chrome.runtime.Port) {
  port.onMessage.addListener((raw: any) => {
    const msg = raw as { topic: string; data: unknown };
    if (!msg || typeof msg.topic !== "string") return;

    switch (msg.topic) {
      case IPC_TOPICS.DECISIONS:
        applyBlurDecisions(msg.data as DecisionsPayload);
        break;
      case IPC_TOPICS.PONG:
        console.log("[CONTENT] pong:", msg.data);
        break;
      case IPC_TOPICS.CONFIG:
        // 런타임 설정 안 씀. 참고 로그만.
        console.log("[CONTENT] config (ignored):", msg.data);
        break;

      case IPC_TOPICS.IMAGE_RESULTS:
        console.log("[CONTENT] IMAGE_RESULTS:", msg.data);

        applyImageDecisions(msg.data as ImageDecisionPayload);
        break;

      default:
        // 무시
        break;
    }
  });
}

function applyBlurDecisions(payload: DecisionsPayload) {
  ensureStyle();
  const total = payload.targets?.length ?? 0;

  if (!total) {
    console.log(`[CONTENT] 서버 결정: 가릴 문장 없음 (url: ${payload.url})`);
    return;
  }

  let applied = 0;
  payload.targets.forEach(t => {
    const el = document.querySelector(t.selector) as HTMLElement | null;
    if (!el) return;

    const safe = t.sentence.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(${safe})`, "g");

    const before = el.innerHTML;
    const after = before.replace(
      re,
      `<span class="cv-blur-sent" data-cv="1" style="filter: blur(6px)">$1</span>`
    );

    if (after !== before) {
      el.innerHTML = after;
      applied++;
      console.log(`[CONTENT] 가림 적용: ${t.selector} ← "${t.sentence}"`);
    }
  });

  console.log(`[CONTENT] 최종 가림 적용 수: ${applied}/${total}`);
}

function ensureStyle() {
  if (document.getElementById("cv-blur-style")) return;
  const style = document.createElement("style");
  style.id = "cv-blur-style";
  style.textContent = `.cv-blur-sent{ background: rgba(0,0,0,.15); border-radius: 4px; }`;
  document.documentElement.appendChild(style);
}
