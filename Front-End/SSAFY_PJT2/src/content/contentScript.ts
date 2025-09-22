

import { initViewportLoader } from "./viewportLoader";
import { initIconMenu } from "./iconMenu";
// import { initCvMetrics } from "./metrics";

// 페이지에서 실행할 초기화 함수들
(() => {
  // initCvMetrics();
  initViewportLoader();  // 뷰포트 로딩중 ㄱㄷ
  initIconMenu();        // 좌측 버튼 같은 UI

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.kind !== "FILTER_DECISIONS" || msg.pageUrl !== location.href) return;

    msg.decisions.forEach((d: any) => {
      const el = document.querySelector(`[data-cv-id="${d.id}"]`);
      if (!el) return;
      switch (d.action) {
        case "hide":
          (el as HTMLElement).style.display = "none";
          break;
        case "blur":
          (el as HTMLElement).style.filter = `blur(${d.blurPx ?? 8}px)`;
          break;
        case "replace":
          el.textContent = d.replacement ?? "█";
          break;
      }
    });
  });
})();
