let injected = false;

export function ensureBlurStyles() {
  if (injected) return;
  injected = true;
  const el = document.createElement("style");
  el.setAttribute("data-cv-style", "blur");
  el.textContent = `
    /* 부분 블러 래퍼 */
    .cv-blur-seg {
      filter: blur(4px);
      background: rgba(0,0,0,0.08);
      border-radius: 2px;
      /* 선택 방지 */
      -webkit-user-select: none; user-select: none;
    }
    .cv-blur-seg:hover { filter: blur(2px); } /* 디버그용: 필요 없으면 제거 */

    /* 엘리먼트 전체 블러 */
    .cv-blur-full {
      filter: blur(5px) contrast(.9);
      -webkit-user-select: none; user-select: none;
    }

    /* 이미 가린 영역 중복 처리 방지용 */
    .cv-blur-mark { pointer-events: none; }
  `;
  document.head.appendChild(el);
}
