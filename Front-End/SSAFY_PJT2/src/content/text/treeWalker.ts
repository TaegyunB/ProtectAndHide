import { VISIBLE_ONLY, SKIP_TAGS } from "../constants";

/**
 * 주어진 엘리먼트에 안정 ID(data-cv-id)를 보장한다.
 * - 기존 id 속성과 충돌하지 않도록 data-* 커스텀 속성을 사용
 * - 이후 역참조는 CSS 셀렉터 [data-cv-id="..."] 로 수행
 */
export function ensureStableId(el: Element): string {
  let id = el.getAttribute("data-cv-id");
  if (!id) {
    id = "t-" + Math.random().toString(36).slice(2, 9);
    el.setAttribute("data-cv-id", id);
  }
  return id;
}

/**
 * 요소 가시성 판정 (MVP 수준)
 * - 보이는 것만 보내면 서버 비용/오탐/인덱스 불일치를 줄일 수 있음
 * - 필요 시 VISIBLE_ONLY=false 로 끌 수 있음
 */
export function isVisible(el: Element): boolean {
  if (!VISIBLE_ONLY) return true;
  const he = el as HTMLElement;
  const cs = getComputedStyle(he);
  if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
  const r = he.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/**
 * 문서에서 "텍스트 노드(Text)"만 순회한다.
 * - 부모가 스킵 태그/콘텐츠 편집 필드/비가시 요소인 경우 제외
 * - **정규화(공백 치환/trim)는 하지 않는다** — 서버/응답 인덱스와 1:1 보존
 * - 단, "공백만 있는 텍스트"는 무의미하므로 제외(raw.trim().length === 0)
 */
export function* iterTextNodes(root: Node): Generator<Text> {
  let kept = 0,
    skipped = 0;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n: Node) => {
      if (!(n instanceof Text)) {
        skipped++;
        return NodeFilter.FILTER_REJECT;
      }

      const p = n.parentElement;
      if (!p) {
        skipped++;
        return NodeFilter.FILTER_REJECT;
      }
      if (p.closest("[contenteditable]")) {
        // 사용자가 입력 중인 필드 등은 제외
        skipped++;
        return NodeFilter.FILTER_REJECT;
      }
      if (SKIP_TAGS.has(p.tagName)) {
        skipped++;
        return NodeFilter.FILTER_REJECT;
      }
      if (p.tagName === "I" || p.tagName === "button" || p.tagName === "a") {
        skipped++;
        return NodeFilter.FILTER_REJECT;
      }
      if (!isVisible(p)) {
        skipped++;
        return NodeFilter.FILTER_REJECT;
      }

      const raw = n.nodeValue ?? "";
      // 문자열은 원문 그대로 유지하되, 공백만 있는 텍스트노드는 제외
      if (raw.trim().length === 0) {
        skipped++;
        return NodeFilter.FILTER_REJECT;
      }

      kept++;
      return NodeFilter.FILTER_ACCEPT;
    },
  } as any);

  let node: Node | null;
  while ((node = walker.nextNode())) yield node as Text;
}
