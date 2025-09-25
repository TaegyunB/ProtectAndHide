// src/content/textFilter/initTextFilter.ts

import { blurAllTextAndExtract } from './findTextNodes';
import { sendTextNodesToServer } from './socketText';
import type { TextNodeInfo } from './type';

export function initTextFilter() {
  const textNodes: TextNodeInfo[] = blurAllTextAndExtract();

  sendTextNodesToServer(textNodes);
}
