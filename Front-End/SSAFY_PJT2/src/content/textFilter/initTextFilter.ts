// src/content/textFilter/initTextFilter.ts

import { blurAllTextAndExtract } from './findTextNodes';
import { sendTextNodesToServer } from './socketText';

export function initTextFilter() {
  console.log('[CONTENT] 텍스트 필터 초기화 시작');

  // 1. 즉시 로딩된 텍스트 처리
  const initialNodes = blurAllTextAndExtract();
  if (initialNodes.length > 0) {
    console.log(`[CONTENT] 초기 텍스트 전송: ${initialNodes.length}개`);
    sendTextNodesToServer(initialNodes);
  } else {
    console.log('[CONTENT] 초기 텍스트 없음');
  }

  // 2. Observer가 지연 로딩 텍스트를 자동으로 처리
  console.log('[CONTENT] 텍스트 필터 초기화 완료 - Observer 활성화됨');
}
