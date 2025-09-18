import { initViewportLoader } from "./viewportLoader";
import { initIconMenu } from "./iconMenu";

import { initCvMetrics } from "./metrics";

// 페이지에서 실행할 초기화 함수들
(() => {
  initCvMetrics();
  //  텍스트 수집 속도 확인용
  // console.log("CleanView content-script loaded!");

  initViewportLoader();  // 뷰포트 로딩중 ㄱㄷ
  initIconMenu();      // 좌측 버튼 같은 UI
})();
