// src/content/contentScript.ts
import { initBridge } from "./bridge";
import { collectOnce } from "./text/collectOnce";
// import { initViewportStreaming } from "./text/viewportStream";

(function main() {
  initBridge();           // BG 포트 연결 + OFFSCREEN:* 리스너 등록
  collectOnce();        // 한번에 다 보내기 테스트
  // initViewportStreaming();
})();
