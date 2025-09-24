// src/content/textBlur.ts
<<<<<<< HEAD
import { emitTextAnalysis } from "./ipc/emits";
import type { TextAnalysisItem, TextAnalysisRequest } from "../types/realtime";
import { buildSelector } from "../utils/querySelectorPlus";

// 테스트 하드코딩
=======
import { emitTextBatch } from "./ipc/emits";
import type { TextBatchItem, TextBatchPayload } from "../types/realtime";
import { buildSelector } from "../utils/querySelectorPlus";

// 테스트 하드코딩
const KEYWORD = "병원";
>>>>>>> 843ef94a2958cd20dddea033e7104b15d4f89498
const MAX_LEN = 10_000;

export function initTextBlur() {
  injectOnce();
  scanViewportAndSend();          // 초기
  observeLazyAndSendOnSettle();   // lazy settle 시 재전송
}

function injectOnce() {
<<<<<<< HEAD
  if (document.querySelector("[data-cv-style]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-cv-style", "1");
  style.textContent = `.cv-blurred{filter:blur(12px) saturate(0)!important}`;
  document.documentElement.appendChild(style);
}

function collectViewportText(): TextAnalysisItem[] {
  const items: TextAnalysisItem[] = [];
=======
  if (document.getElementById("cv-blur-style")) return;
  const style = document.createElement("style");
  style.id = "cv-blur-style";
  style.textContent = `.cv-blur-sent{ background: rgba(0,0,0,.15); border-radius: 4px; }`;
  document.documentElement.appendChild(style);
}

function collectViewportText(): TextBatchItem[] {
  const items: TextBatchItem[] = [];
>>>>>>> 843ef94a2958cd20dddea033e7104b15d4f89498
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  let node = walker.currentNode as Element | null;

  const vh = innerHeight, vw = innerWidth;
<<<<<<< HEAD
=======

>>>>>>> 843ef94a2958cd20dddea033e7104b15d4f89498
  while (node) {
    const el = node as HTMLElement;
    const rect = el.getBoundingClientRect?.();
    if (rect && rect.bottom >= 0 && rect.right >= 0 && rect.top <= vh && rect.left <= vw) {
<<<<<<< HEAD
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
=======
      const tag = el.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea") { node = walker.nextNode() as Element; continue; }
      const text = (el.innerText || "").trim();
      if (text && text.length <= MAX_LEN) {
        const selector = buildSelector(el);
        items.push({ elementId: el.id || "", selector, text });
      }
    }
    node = walker.nextNode() as Element;
>>>>>>> 843ef94a2958cd20dddea033e7104b15d4f89498
  }
  return items;
}

function scanViewportAndSend() {
<<<<<<< HEAD
  const items = collectViewportText();
  if (!items.length) return;

  const payload: TextAnalysisRequest = { items };

  // 디버그 로그(보낸 수·미리보기·바이트)
  const preview = items.slice(0, 5).map(i => i.elementId);
  const bytes = new Blob([JSON.stringify(payload)]).size;
  console.log("[CONTENT] → text-analysis",
    { count: items.length, bytes, preview });

  emitTextAnalysis(payload);
}


function observeLazyAndSendOnSettle() {
  let timer: number | null = null;
  const obs = new MutationObserver(() => {
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(scanViewportAndSend, 600);
  });
  obs.observe(document.documentElement, { subtree: true, childList: true });
=======
  const all = collectViewportText();
  const total = all.length;
  const filtered = all.filter(i => i.text.includes(KEYWORD)); // 프리필터(테스트)

  if (filtered.length === 0) {
    console.log(`[CONTENT] 키워드 '${KEYWORD}' 문장 없음 → 전송 생략 (scanned=${total})`);
    return;
  }

  const reqId = crypto.randomUUID();
  console.log(
    `[CONTENT] 키워드 '${KEYWORD}' 포함 요소 ${filtered.length}/${total}개 → 서버로 배치 전송 (reqId=${reqId})`
  );

  const payload: TextBatchPayload = {
    url: location.href,
    items: filtered,
    ts: Date.now(),
    reqId,
    keywords: [KEYWORD], // 타입에 필드 추가했으면 유지, 아니면 삭제해도 OK
    maxLen: MAX_LEN,     // ↑ 동일
  };
  emitTextBatch(payload);
}

function observeLazyAndSendOnSettle() {
  const io = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) {
      setTimeout(scanViewportAndSend, 120);
    }
  }, { root: null, threshold: 0.2 });

  document.querySelectorAll("img, video, [data-lazy], [loading]").forEach(el => io.observe(el));
>>>>>>> 843ef94a2958cd20dddea033e7104b15d4f89498
}
