// src/content/textBlur.ts
import { emitTextAnalysis } from "./ipc/emits";
import type { TextAnalysisItem, TextAnalysisRequest } from "../types/realtime";
import { buildSelector } from "../utils/querySelectorPlus";

// 테스트 하드코딩
const MAX_LEN = 10_000;

export function initTextBlur() {
  injectOnce();
  scanViewportAndSend();          // 초기
  observeLazyAndSendOnSettle();   // lazy settle 시 재전송
}

function injectOnce() {
  if (document.querySelector("[data-cv-style]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-cv-style", "1");
  style.textContent = `.cv-blurred{filter:blur(12px) saturate(0)!important}`;
  document.documentElement.appendChild(style);
}

function collectViewportText(): TextAnalysisItem[] {
  const items: TextAnalysisItem[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  let node = walker.currentNode as Element | null;

  const vh = innerHeight, vw = innerWidth;
  while (node) {
    const el = node as HTMLElement;
    const rect = el.getBoundingClientRect?.();
    if (rect && rect.bottom >= 0 && rect.right >= 0 && rect.top <= vh && rect.left <= vw) {
      const tag = el.tagName?.toLowerCase();
      if (!tag) { node = walker.nextNode() as Element | null; continue; }

      // 텍스트 노드 포함 엘리먼트만
      const text = (el.innerText || "").trim();
      if (text && text.length <= MAX_LEN) {
        const elementId = el.id || buildSelector(el); // querySelectorPlus로 식별자 보강
        items.push({
          elementId,
          content: text,
          pageUrl: location.href,
          elementMetadata: { tagName: tag },
        });
      }
    }
    node = walker.nextNode() as Element | null;
  }
  return items;
}

const genReqId = () =>
  "req_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);


function scanViewportAndSend() {
  const items = collectViewportText();
  if (!items.length) return;

  // const payload: TextAnalysisRequest = { items };

  const reqId = genReqId();
    const payload: TextAnalysisRequest = {
      reqId,                 // <= 넣기!
      items,                 // 스캔한 텍스트들
      url: location.href,
      ts: Date.now(),
    };

  // 디버그 로그(보낸 수·미리보기·바이트)
  // const preview = items.slice(0, 5).map(i => i.elementId);
  // const bytes = new Blob([JSON.stringify(payload)]).size;
  // console.log("[CONTENT] → text-analysis",
  //   { count: items.length, bytes, preview });

  
  emitTextAnalysis(payload);
}


function observeLazyAndSendOnSettle() {
  let timer: number | null = null;
  const obs = new MutationObserver(() => {
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(scanViewportAndSend, 600);
  });
  obs.observe(document.documentElement, { subtree: true, childList: true });
}
