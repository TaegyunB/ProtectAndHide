/**
 * 서버 응답(인덱스 기반)을 DOM에 적용하는 모듈
 * 전제: __cvIndexMaps(elementId) → [{ node: Text; off: number }] (길이 = content.length)
 */

type FilteredIndex = {
  start: number;     // inclusive
  end: number;       // exclusive
  type: string;      // 예: "VI", "IN" 등
  confidence?: number;
};

type ElementDecision = {
  elementId: string;
  filteredIndexes: FilteredIndex[];
  originalLength: number;
  processedAt: string;
  processingTime: number;
};

export type DecisionsIndexPayload = {
  processingTime: number; // 전체 배치 처리 시간
  processedAt: string;
  results: ElementDecision[];
  reqId?: string;
};

import { ensureBlurStyles } from "./blurStyles";

/** 안전한 범위 보정 */
function clampRange(start: number, end: number, max: number): [number, number] {
  let s = Math.max(0, Math.min(start, max));
  let e = Math.max(0, Math.min(end, max));
  if (e < s) [s, e] = [e, s];
  return [s, e];
}

/** 겹치는 구간 정리: [start, end) 기반 merge */
function mergeRanges(ranges: Array<[number, number]>): Array<[number, number]> {
  if (ranges.length <= 1) return ranges;
  ranges.sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  let [cs, ce] = ranges[0];
  for (let i = 1; i < ranges.length; i++) {
    const [s, e] = ranges[i];
    if (s <= ce) {
      ce = Math.max(ce, e);
    } else {
      out.push([cs, ce]);
      [cs, ce] = [s, e];
    }
  }
  out.push([cs, ce]);
  return out;
}

/** 이미 적용된 마킹을 제거(해당 elementId 범위만 정리) */
function clearPreviousMarks(rootEl: Element) {
  // 부분 래퍼 해제
  rootEl.querySelectorAll("span.cv-blur-seg.cv-blur-mark").forEach((seg) => {
    // unwrap
    const parent = seg.parentNode!;
    while (seg.firstChild) parent.insertBefore(seg.firstChild, seg);
    parent.removeChild(seg);
  });
  // 전체 블러 클래스 제거
  rootEl.classList.remove("cv-blur-full");
}

/** TextNode 구간을 <span class="cv-blur-seg">로 감싸기 */
function wrapOnTextNode(tn: Text, startOff: number, endOff: number) {
  // 이미 분할된 환경 대비: 경계 체크
  const len = tn.data.length;
  const s = Math.max(0, Math.min(startOff, len));
  const e = Math.max(0, Math.min(endOff, len));
  if (e <= s) return;

  // [0..s) [s..e) [e..]
  const mid = s > 0 ? tn.splitText(s) : tn;
  const tail = mid.splitText(e - s);

  // mid가 타깃 구간
  const span = tn.ownerDocument!.createElement("span");
  span.className = "cv-blur-seg cv-blur-mark";
  mid.parentNode!.replaceChild(span, mid);
  span.appendChild(mid);
}

/**
 * 한 elementId에 대해 부분 범위들을 실제 TextNode 단위로 나눠 wrap
 * 전제: elementId는 buildItemsFromTextNodes에서 "텍스트 노드 기준"으로 생성됨
 */
function applyRangesToElement(elementId: string, ranges: Array<[number, number]>) {
  // 인덱스 → 텍스트노드 매핑
  const map: Array<{ node: Text; off: number }> | undefined =
    (window as any).__cvIndexMaps?.get(elementId);

  if (!map || map.length === 0) return;

  // 이 elementId가 가리키는 대표 TextNode의 루트(부모)
  const tn0 = map[0].node;
  const rootEl: Element | null = tn0?.parentElement;
  if (!rootEl) return;

  // 기존 마킹 제거(동일 elementId 재적용 대비)
  clearPreviousMarks(rootEl);

  // 빠른 케이스: 전체 블러 (start==0 && end==0 이 들어온다고 했음)
  if (ranges.length === 1 && ranges[0][0] === 0 && ranges[0][1] === 0) {
    rootEl.classList.add("cv-blur-full");
    return;
  }

  // 인덱스 범위를 텍스트노드별 로컬 오프셋으로 나눔
  // map[k] = { node, off } 이므로, k는 원문 content 인덱스
  // 노드별 최소/최대 오프셋 수집
  const byNode = new Map<Text, Array<[number, number]>>();

  for (const [S, E] of ranges) {
    const s = Math.max(0, Math.min(S, map.length));
    const e = Math.max(0, Math.min(E, map.length));
    if (e <= s) continue;

    // s..e-1 각 문자에 대해 node별 구간 합치기
    let curNode: Text | null = null;
    let runStart = -1;
    for (let k = s; k < e; k++) {
      const entry = map[k];
      if (!entry) break;
      const node = entry.node;
      const off = entry.off;
      if (node !== curNode) {
        // flush 이전 run
        if (curNode && runStart >= 0) {
          let arr = byNode.get(curNode);
          if (!arr) byNode.set(curNode, (arr = []));
          arr.push([runStart, map[k - 1].off + 1]);
        }
        // 새로운 run 시작
        curNode = node;
        runStart = off;
      }
    }
    // flush 마지막 run
    if (curNode && runStart >= 0) {
      let arr = byNode.get(curNode);
      if (!arr) byNode.set(curNode, (arr = []));
      // e-1의 off + 1
      const lastOff = map[e - 1]?.off ?? runStart;
      arr.push([runStart, lastOff + 1]);
    }
  }

  // 노드별로 merge 후 wrap
  for (const [tn, segs] of byNode.entries()) {
    const merged = mergeRanges(segs);
    // 뒤에서부터 wrap해야 인덱스 불변성 유지
    for (let i = merged.length - 1; i >= 0; i--) {
      const [s, e] = merged[i];
      wrapOnTextNode(tn, s, e);
    }
  }
}

/** 메인 진입점: 서버 응답(payload.results)을 DOM에 반영 */
export function applyDecisions(payload: DecisionsIndexPayload) {
  ensureBlurStyles();
  if (!payload || !Array.isArray(payload.results)) return;

  for (const res of payload.results) {
    const elId = res.elementId;
    if (!elId) continue;

    // 규약: (0,0) 하나만 오면 전체 블러
    if (
      res.filteredIndexes.length === 1 &&
      res.filteredIndexes[0].start === 0 &&
      res.filteredIndexes[0].end === 0
    ) {
      applyRangesToElement(elId, [[0, 0]]);
      continue;
    }

    // 정상 범위 처리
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
