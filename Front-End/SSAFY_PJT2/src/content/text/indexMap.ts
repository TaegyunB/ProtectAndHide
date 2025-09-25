// 올바른 부모 찾기 테스트 버전

import type { AnalyzeTextItem } from "../../types/realtime";
import { iterTextNodes, ensureStableId, isVisible } from "./treeWalker";
import { DEBUG_TEXT, TEXT_MAX } from "../constants";

const log = (...a: any[]) => DEBUG_TEXT && console.log("[TEXT:indexMap]", ...a);

// 문단/블록으로 취급할 선택자
const BLOCK_BASE_SELECTOR =
  "p, li, blockquote, figcaption, pre, code, td, th, dt, dd," +
  "h1, h2, h3, h4, h5, h6";

// 섹셔닝/레이아웃 후보(문단을 못 찾을 때 보조)
const LAYOUT_CANDIDATE =
  "div, section, main, aside, header, footer, nav, article";

/** ARTICLE/BODY/HTML을 넘지 않고 위로 탐색하여 문단/블록을 고른다 */
function pickBaseElement(start: Element): Element {
  let cur: Element | null = start;
  let bestLayout: Element | null = null;

  while (cur && !/^(ARTICLE|BODY|HTML)$/i.test(cur.tagName)) {
    if (cur.matches(BLOCK_BASE_SELECTOR)) return cur;
    if (!bestLayout && cur.matches(LAYOUT_CANDIDATE)) bestLayout = cur;
    cur = cur.parentElement;
  }
  // 문단을 못 찾았다면 차선의 레이아웃 후보, 그것도 없으면 start 자신
  return bestLayout ?? start;
}

// 전역: elementId -> 인덱스맵 (content[i] -> { node, off })
(window as any).__cvIndexMaps =
  (window as any).__cvIndexMaps || new Map<string, { node: Text; off: number }[]>();

export function buildItemsFromTextNodes(tnodes: Iterable<Text>): AnalyzeTextItem[] {
  const t0 = performance.now();
  const items: AnalyzeTextItem[] = [];
  let truncated = 0, empty = 0, invisible = 0;

  const perBaseSeq = new WeakMap<Element, number>();

  for (const tn of tnodes) {
    const p = tn.parentElement!;
    if (!p || !isVisible(p)) { invisible++; continue; }

    const raw = tn.nodeValue ?? "";
    if (!/\S/.test(raw)) { empty++; continue; }

    // ✅ 기사 전체가 아닌 "문단/블록"을 베이스로 선택
    const baseEl = pickBaseElement(p);
    const baseId = ensureStableId(baseEl);

    // 같은 문단 안의 여러 텍스트 노드를 구분하기 위한 seq
    const seq = perBaseSeq.get(baseEl) ?? 0;
    perBaseSeq.set(baseEl, seq + 1);

    // elementId = "<data-cv-id>::tN"
    const elementId = `${baseId}::t${seq}`;

    // content = 원문 그대로, 길이만 컷
    let content = raw;
    const map: { node: Text; off: number }[] = new Array(content.length);
    for (let i = 0; i < content.length; i++) map[i] = { node: tn, off: i };

    if (content.length > TEXT_MAX) {
      content = content.slice(0, TEXT_MAX);
      (map as any).length = TEXT_MAX;
      truncated++;
    }

    (window as any).__cvIndexMaps.set(elementId, map);

    items.push({
      elementId,
      content,
      pageUrl: location.href,
      elementMetadata: { elementId, tagName: baseEl.tagName.toLowerCase() }, // ← base 기준
    });
  }

  const dt = Math.round(performance.now() - t0);
  log(`built items=${items.length}, truncated=${truncated}, empty=${empty}, invisible=${invisible}, in ${dt}ms`);
  return items;
}

export function buildItems(): AnalyzeTextItem[] {
  return buildItemsFromTextNodes(iterTextNodes(document.body));
}
