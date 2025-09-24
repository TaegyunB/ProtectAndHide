// src/content/text/viewportStream.ts
import type { AnalyzeTextItem, ReqId } from "../../types/realtime";
import { iterTextNodes, isVisible } from "./treeWalker";
import { buildItemsFromTextNodes } from "./indexMap";
import { emitTextBatch } from "../ipc/emits";

// ===== 튜닝 포인트 =====
const ROOT_MARGIN = "200px 0px";  // 곧 보일 영역 프리페치
const MAX_ITEMS_PER_FLUSH = 200;  // 한 번에 전송할 아이템 상한
//const INLINE_SKIP = new Set(["SPAN", "I"]); // inline 부모 스킵 정책(동일 적용)
// =======================

// 후보로 들어온 "부모 엘리먼트"
const pendingParents = new Set<Element>();

// 중복/변경 감지 (elementId + hash(content))
const lastHash = new Map<string, string>();
const lastHashByText = new WeakMap<Text, string>();

// 간단 해시(FNV-1a). 암호화/보안용 아님. 변경 감지 전용.
function hashStr(s: string): string {
  let h = 0x811c9dc5 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h.toString(16);
}

function reqId(): ReqId {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// 현재 DOM에서 "텍스트 노드의 부모"를 한 번에 긁어 IO에 등록
function bootstrapObserve(root: Element = document.body, io: IntersectionObserver) {
  const parents = new Set<Element>();
  for (const tn of iterTextNodes(root)) {
    const p = tn.parentElement!;
    if (!p || !isVisible(p)) continue;
    //if (INLINE_SKIP.has(p.tagName)) continue;
    parents.add(p);
  }
  for (const p of parents) io.observe(p);
}

// 추가된 노드만 대상에 편입(무한 스크롤/SPA 대응)
function attachMutationObserver(io: IntersectionObserver) {
  const mo = new MutationObserver((muts) => {
    const cand = new Set<Element>();
    for (const m of muts) {
      m.addedNodes.forEach((n) => {
        if (n.nodeType === Node.ELEMENT_NODE) {
          const el = n as Element;
          cand.add(el);
          // 새로 붙은 조상 중 텍스트 부모가 될 만한 것들을 빠르게 스캔
          for (const tn of iterTextNodes(el)) {
            const p = tn.parentElement!;
            if (!p || !isVisible(p)) continue;
            //if (INLINE_SKIP.has(p.tagName)) continue;
            cand.add(p);
          }
        }
      });
    }
    cand.forEach((el) => io.observe(el));
  });

  mo.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  // 페이지 이동/해제 시 정리
  window.addEventListener("pagehide", () => mo.disconnect());
  window.addEventListener("unload", () => mo.disconnect());
}

// observer → 후보 큐
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) pendingParents.add(e.target as Element);
  }
  scheduleFlush();
}, { root: null, rootMargin: ROOT_MARGIN, threshold: 0 });

// 부모 집합 → 텍스트 노드 제너레이터
function* uniqueTextNodesUnder(parents: Set<Element>): Iterable<Text> {
  const seen = new Set<Text>();
  for (const p of parents) {
    for (const tn of iterTextNodes(p)) {
      if (seen.has(tn)) continue;
      seen.add(tn);
      yield tn;
    }
  }
}

// rAF 스케줄링
let rafScheduled = false;
function scheduleFlush() {
  if (rafScheduled) return;
  rafScheduled = true;
  requestAnimationFrame(() => {
    rafScheduled = false;
    flush();
  });
}

// 배치 전송
function flush() {
  if (pendingParents.size === 0) return;

  const parents = new Set(pendingParents);
  pendingParents.clear();

  const items = buildItemsFromTextNodes(uniqueTextNodesUnder(parents));

  // 증분 필터링 + 전송 상한
  const out: AnalyzeTextItem[] = [];
  for (const it of items) {
    const map = (window as any).__cvIndexMaps.get(it.elementId) as { node: Text; off: number }[] | undefined;
    const tn = map?.[0]?.node;
    const h = hashStr(it.content);

    if (tn) {
      const prev = lastHashByText.get(tn);
      if (prev === h) continue;    // 같은 Text 노드 + 같은 내용 → 스킵
      lastHashByText.set(tn, h);
    } else {
      // 인덱스맵을 못 찾는 예외 케이스 대비: elementId 기준 백업 필터
      const prev = lastHash.get(it.elementId);
      if (prev === h) continue;
      lastHash.set(it.elementId, h);
    }

    out.push(it);
    if (out.length >= MAX_ITEMS_PER_FLUSH) break;
  } // ← for 닫기

  if (out.length > 0) {
    // 🔎 디버그: 전역 저장 + 표 요약
    (window as any).__cvLastBatch = out;
    console.log("[DEBUG] __cvLastBatch (full array)", out);
    console.table(
      out.slice(0, 50).map((it, i) => ({
        i,
        elementId: it.elementId,
        tag: it.elementMetadata.tagName,
        len: it.content.length,
        text: it.content.replace(/\s+/g, " "),
      }))
    );

    emitTextBatch(out, reqId());
  }
}

// 공개 초기화 함수: 엔트리에서 호출
export function initViewportStreaming() {
  // 1) 초기 DOM을 관찰 대상으로 등록
  bootstrapObserve(document.body, io);
  // 2) DOM 변화(무한스크롤 등)도 관찰해 신규 요소를 관찰군에 합류
  attachMutationObserver(io);
  // 3) 첫 프레임에 한 번 플러시
  scheduleFlush();

  // 스크롤/리사이즈에 맞춰 플러시(IntersectionObserver만으로도 충분하지만 보조용)
  window.addEventListener("scroll", scheduleFlush, { passive: true });
  window.addEventListener("resize", scheduleFlush);

  // 페이지 종료 시 정리
  window.addEventListener("pagehide", () => io.disconnect());
  window.addEventListener("unload", () => io.disconnect());
}
