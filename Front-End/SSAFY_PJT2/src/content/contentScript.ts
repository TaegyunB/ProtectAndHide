import { initBridge } from "./bridge";
import { initViewportLoader } from "./viewportLoader";
import { initIconMenu } from "./iconMenu";
import { scanAndSendViewportImages } from "./imageScan";   // ★ 추가
import { initTextBlur } from "./textBlur";


console.log("[CONTENT] boot — id:", chrome.runtime?.id);


(function main() {
  initBridge();
  try { initViewportLoader(); } catch {}
  try { initIconMenu(); } catch {}

  initTextBlur();

  // === 최초/지연된 렌더 시 이미지 배치 송신 ===
  scanAndSendViewportImages();
  const obs = new IntersectionObserver(() => scanAndSendViewportImages(), { root: null, threshold: 0.1 });
  document.querySelectorAll("img").forEach(img => obs.observe(img));
})();
