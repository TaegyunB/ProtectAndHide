// src/content/text/indexMap.ts
import type { AnalyzeTextItem } from "../../types/realtime";
import { iterTextNodes, ensureStableId, isVisible } from "./treeWalker";
import { DEBUG_TEXT, TEXT_MAX } from "../constants";

const log = (...a: any[]) => DEBUG_TEXT && console.log("[TEXT:indexMap]", ...a);

// 전역: elementId -> 인덱스맵 (content[i] -> { node, off })
(window as any).__cvIndexMaps =
  (window as any).__cvIndexMaps || new Map<string, { node: Text; off: number }[]>();

/** 공용: 주어진 텍스트 노드 이터러블 → AnalyzeTextItem[] 생성 */
export function buildItemsFromTextNodes(tnodes: Iterable<Text>): AnalyzeTextItem[] {
  const t0 = performance.now();
  const items: AnalyzeTextItem[] = [];
  let truncated = 0, empty = 0, invisible = 0;

  const perParentSeq = new WeakMap<Element, number>();
  //const INLINE_SKIP = new Set(["SPAN", "I"]); // 필요 시 확장

  for (const tn of tnodes) {
    const p = tn.parentElement!;
    if (!p || !isVisible(p)) { invisible++; continue; }
    //if (INLINE_SKIP.has(p.tagName)) continue;

    const raw = tn.nodeValue ?? "";
    if (!/\S/.test(raw)) { empty++; continue; }

    const baseId = ensureStableId(p);
    const seq = perParentSeq.get(p) ?? 0;
    perParentSeq.set(p, seq + 1);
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
      elementMetadata: { elementId, tagName: p.tagName.toLowerCase() },
    });
  }

  const dt = Math.round(performance.now() - t0);
  log(`built items=${items.length}, truncated=${truncated}, empty=${empty}, invisible=${invisible}, in ${dt}ms`);
  return items;
}

/** 그대로 유지: 문서 전체 수집(하위호환) */
export function buildItems(): AnalyzeTextItem[] {
  return buildItemsFromTextNodes(iterTextNodes(document.body));
}