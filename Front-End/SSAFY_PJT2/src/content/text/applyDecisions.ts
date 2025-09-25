import type { DecisionsIndexPayload } from "../../types/realtime";
import { ensureBlurStyles } from "./blurStyles";

function clampRange(start: number, end: number, max: number): [number, number] {
  let s = Math.max(0, Math.min(start, max));
  let e = Math.max(0, Math.min(end, max));
  if (e < s) [s, e] = [e, s];
  return [s, e];
}

function mergeRanges(ranges: Array<[number, number]>): Array<[number, number]> {
  if (ranges.length <= 1) return ranges;
  ranges.sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  let [cs, ce] = ranges[0];
  for (let i = 1; i < ranges.length; i++) {
    const [s, e] = ranges[i];
    if (s <= ce) ce = Math.max(ce, e);
    else { out.push([cs, ce]); [cs, ce] = [s, e]; }
  }
  out.push([cs, ce]);
  return out;
}

function clearPreviousMarks(rootEl: Element) {
  rootEl.querySelectorAll("span.cv-blur-seg.cv-blur-mark").forEach((seg) => {
    const parent = seg.parentNode!;
    while (seg.firstChild) parent.insertBefore(seg.firstChild, seg);
    parent.removeChild(seg);
  });
  rootEl.classList.remove("cv-blur-full");
}

function wrapOnTextNode(tn: Text, startOff: number, endOff: number) {
  const len = tn.data.length;
  const s = Math.max(0, Math.min(startOff, len));
  const e = Math.max(0, Math.min(endOff, len));
  if (e <= s) return;

  const mid = s > 0 ? tn.splitText(s) : tn;
  mid.splitText(e - s);

  const span = tn.ownerDocument!.createElement("span");
  span.className = "cv-blur-seg cv-blur-mark";
  mid.parentNode!.replaceChild(span, mid);
  span.appendChild(mid);
}

function getBaseElementFromElementId(elementId: string): Element | null {
  const baseId = elementId.split("::", 1)[0]; // "<data-cv-id>"
  if (!baseId) return null;
  const el = document.querySelector(`[data-cv-id="${baseId}"]`);
  // 방어: ARTICLE/BODY/HTML이면 감싸지 않도록 한 번 더 축소
  if (el && /^(ARTICLE|BODY|HTML)$/i.test(el.tagName)) {
    // 가장 가까운 문단/블록 자식으로 축소
    const child = el.querySelector(
      "p, li, blockquote, figcaption, pre, code, td, th, dt, dd, h1, h2, h3, h4, h5, h6"
    ) || el.firstElementChild;
    return (child as Element) || null;
  }
  return el;
}

function applyRangesToElement(elementId: string, ranges: Array<[number, number]>) {
  const map: Array<{ node: Text; off: number }> | undefined =
    (window as any).__cvIndexMaps?.get(elementId);
  if (!map || map.length === 0) return;

  const rootEl = getBaseElementFromElementId(elementId) || map[0]?.node?.parentElement;
  if (!rootEl) return;

  clearPreviousMarks(rootEl);

  if (ranges.length === 1 && ranges[0][0] === 0 && ranges[0][1] === 0) {
    rootEl.classList.add("cv-blur-full");
    return;
  }

  const byNode = new Map<Text, Array<[number, number]>>();

  for (const [S, E] of ranges) {
    const s = Math.max(0, Math.min(S, map.length));
    const e = Math.max(0, Math.min(E, map.length));
    if (e <= s) continue;

    let curNode: Text | null = null;
    let runStart = -1;
    for (let k = s; k < e; k++) {
      const entry = map[k];
      if (!entry) break;
      const node = entry.node;
      const off = entry.off;
      if (node !== curNode) {
        if (curNode && runStart >= 0) {
          let arr = byNode.get(curNode);
          if (!arr) byNode.set(curNode, (arr = []));
          arr.push([runStart, map[k - 1].off + 1]);
        }
        curNode = node;
        runStart = off;
      }
    }
    if (curNode && runStart >= 0) {
      let arr = byNode.get(curNode);
      if (!arr) byNode.set(curNode, (arr = []));
      const lastOff = map[e - 1]?.off ?? runStart;
      arr.push([runStart, lastOff + 1]);
    }
  }

  for (const [tn, segs] of byNode.entries()) {
    const merged = mergeRanges(segs);
    for (let i = merged.length - 1; i >= 0; i--) {
      const [s, e] = merged[i];
      wrapOnTextNode(tn, s, e);
    }
  }
}

export function applyDecisions(payload: DecisionsIndexPayload) {
  ensureBlurStyles();
  if (!payload || !Array.isArray(payload.results)) return;

  for (const res of payload.results) {
    const elId = res.elementId;
    if (!elId) continue;

    if (
      res.filteredIndexes.length === 1 &&
      res.filteredIndexes[0].start === 0 &&
      res.filteredIndexes[0].end === 0
    ) {
      applyRangesToElement(elId, [[0, 0]]);
      continue;
    }

    const map: Array<{ node: Text; off: number }> | undefined =
      (window as any).__cvIndexMaps?.get(elId);
    if (!map) continue;

    const max = map.length;
    const ranges: Array<[number, number]> = [];
    for (const fi of res.filteredIndexes) {
      const [s, e] = clampRange(fi.start, fi.end, max);
      if (e > s) ranges.push([s, e]);
    }
    if (ranges.length === 0) continue;

    applyRangesToElement(elId, mergeRanges(ranges));
  }
}
