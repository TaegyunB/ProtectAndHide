// // src/content/contentScript.ts
// import { initBridge } from "./bridge";
// import { initViewportLoader } from "./viewportLoader";
// import { initIconMenu } from "./iconMenu";
// import { initTextBlur } from "./textBlur";

// (function main() {
//   initBridge();           // BG 포트 연결 + OFFSCREEN:* 리스너 등록
//   try { initViewportLoader(); } catch {}
//   try { initIconMenu(); } catch {}
//   initTextBlur();         // ← 스캔/전송 시작
// })();

import { initBridge } from "./bridge";
import { initViewportLoader } from "./viewportLoader";
import { initIconMenu } from "./iconMenu";
import { scanAndSendViewportImages } from "./imageScan";   // ★ 추가

console.log("[CONTENT] boot — id:", chrome.runtime?.id);


(function main() {
  initBridge();
  try { initViewportLoader(); } catch {}
  try { initIconMenu(); } catch {}

  // === 최초/지연된 렌더 시 이미지 배치 송신 ===
  scanAndSendViewportImages();
  const obs = new IntersectionObserver(() => scanAndSendViewportImages(), { root: null, threshold: 0.1 });
  document.querySelectorAll("img").forEach(img => obs.observe(img));
})();
