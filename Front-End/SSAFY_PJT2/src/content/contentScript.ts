

// src/content/contentScript.ts
import { initBridge } from "./bridge";
import { initViewportLoader } from "./viewportLoader";
import { initIconMenu } from "./iconMenu";
// import { initTextBlur } from "./blurText";
import { initImageBlur } from "./blurImage";

console.log("[CONTENT] boot — id:", chrome.runtime?.id);

(function main() {
  initBridge();           // BG 포트 연결 + OFFSCREEN:* 리스너 등록
  try { initViewportLoader(); } catch {}
  try { initIconMenu(); } catch {}
  
  // initTextScan();
  // initImageScan();
  
  initImageBlur();
  // initTextBlur();


  // === 최초/지연된 렌더 시 이미지 배치 송신 ===
  // const obs = new IntersectionObserver(() => initImageScan(), { root: null, threshold: 0.1 });
  // document.querySelectorAll("img").forEach(img => obs.observe(img));
})();
