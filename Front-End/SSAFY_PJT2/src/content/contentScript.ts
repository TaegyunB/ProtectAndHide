// src/content/contentScript.ts

import { initBridge } from './bridge';
// import { initViewportLoader } from './viewportLoader';
// import { initIconMenu } from './iconMenu';
// import { initTextBlur } from './textBlur';
import { initTextFilter } from './textFilter/initTextFilter';

(function main() {
  initBridge(); // BG 포트 연결 + OFFSCREEN:* 리스너 등록
  initTextFilter();
})();
