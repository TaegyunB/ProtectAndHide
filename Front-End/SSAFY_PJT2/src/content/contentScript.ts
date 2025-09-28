// src/content/contentScript.ts
import { initBridge } from "./bridge";
// import { initViewportLoader } from "./viewportLoader";
import { initIconMenu } from "./iconMenu";

import { ensureStyle, ensureOverlayCSS } from "./imageBlur";
import { initYoutubeScan } from "./youtubeScan";
import { initImageScan } from "./imageScan";
import { initTextFilter } from "./textFilter/initTextFilter";

console.log("[CONTENT] boot — id:", chrome.runtime?.id);

// (선택) 기존 prelock을 “무장된 IMG만 블러 제외” 형태로 축소
function takeoverPrelockToArmed() {
  const pre = document.getElementById('cv-prelock-style') as HTMLStyleElement | null;
  if (!pre) return;
  pre.textContent = `
  img:not([data-cv-armed="1"]) {
    filter: blur(12px) saturate(0.8) brightness(0.95) !important;
    transition: none !important;
    }
    `;
  }
  
  function inViewport(el: Element): boolean {
    const r = el.getBoundingClientRect();
    const H = window.innerHeight || document.documentElement.clientHeight;
    const W = window.innerWidth || document.documentElement.clientWidth;
    return r.bottom > 0 && r.right > 0 && r.top < H && r.left < W;
  }
  
// 보이는 IMG에 바로 “무장+임시 블러”만 적용(UX 부드럽게)
function armVisibleImgsLite() {
  const imgs = Array.from(document.querySelectorAll('img')).filter(inViewport);
  for (const img of imgs as HTMLImageElement[]) {
    img.setAttribute('data-cv-armed', '1');
    if (!img.classList.contains('cv-blurred-temp')) {
      img.classList.add('cv-blurred-temp');
    }
  }
}

(function main() {
  takeoverPrelockToArmed();
  armVisibleImgsLite();

  initBridge();
  initTextFilter();
  // try { initViewportLoader(); } catch {}
  try { initIconMenu(); } catch {}

  // 표시 관련 CSS(한 번만)
  ensureStyle();
  ensureOverlayCSS();

  // 유튜브면 유튜브 스캔, 아니면 일반 스캔
  if (location.hostname.includes('youtube.com')) {
    initYoutubeScan();
  } else {
    initImageScan();
  }
})();
