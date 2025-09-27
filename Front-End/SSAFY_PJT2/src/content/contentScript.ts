// src/content/contentScript.ts
import { initBridge } from "./bridge";
import { initViewportLoader } from "./viewportLoader";
import { initIconMenu } from "./iconMenu";
import { initImageBlur } from "./ImageBlur";


console.log("[CONTENT] boot — id:", chrome.runtime?.id);

/** prelock 스타일을 제어형으로 축소 (armed 아닌 IMG만 블러) */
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

/** 뷰포트 내인지 간단 체크 (의존 없음) */
function inViewport(el: Element): boolean {
  const r = el.getBoundingClientRect();
  const H = window.innerHeight || document.documentElement.clientHeight;
  const W = window.innerWidth || document.documentElement.clientWidth;
  return r.bottom > 0 && r.right > 0 && r.top < H && r.left < W;
}

/** 보이는 IMG를 즉시 무장 + 임시블러 (오버레이는 blurImage가 맡음) */
function armVisibleImgsLite() {
  const imgs = Array.from(document.querySelectorAll('img')).filter(inViewport);
  for (const img of imgs as HTMLImageElement[]) {
    // prelock 대상에서 제외되도록 먼저 무장
    img.setAttribute('data-cv-armed', '1');

    // 이미 임시블러면 스킵
    if (!img.classList.contains('cv-blurred-temp')) {
      img.classList.add('cv-blurred-temp');
    }
  }
}


(function main() {
  takeoverPrelockToArmed();
  armVisibleImgsLite();

  



  initBridge();           // BG 포트 연결 + OFFSCREEN:* 리스너 등록
  try { initViewportLoader(); } catch {}
  try { initIconMenu(); } catch {}

  initImageBlur();

})();



