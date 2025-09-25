// src/content/textFilter/findTextNodes.ts

import { textNodeMap } from './store';
import type { TextNodeInfo } from './type';

export function blurAllTextAndExtract(): TextNodeInfo[] {
  const textNodes: TextNodeInfo[] = [];
  const collectedNodes: Text[] = [];

  // 모든 텍스트 노드 수집
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    (node) => {
      if (
        node !== null &&
        node.parentElement &&
        (node.parentElement.tagName === 'BUTTON' ||
          node.parentElement.tagName === 'I' ||
          node.parentElement.tagName === 'A') &&
        typeof node.textContent === 'string' &&
        node.textContent.trim() &&
        isNaN(Number(node.textContent))
      ) {
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_REJECT;
    },
  );

  // treeWalker 참조 유지를 위해 한 번에 변경
  let node;
  while ((node = walker.nextNode())) {
    collectedNodes.push(node as Text);
  }

  // 역순으로 처리 (DOM 구조 변경 시 인덱스 영향 최소화)
  for (let i = collectedNodes.length - 1; i >= 0; i--) {
    const textNode = collectedNodes[i];
    const id = `text_${i}`;

    console.log('created id: ', id);

    // 텍스트를 span으로 래핑해서 블러 적용
    const span = document.createElement('span');
    span.className = 'blur-default';
    span.textContent = textNode.textContent;
    span.dataset.textNodeId = id;

    if (!textNode.parentNode) continue;

    // 기존 텍스트 노드를 span으로 교체
    textNode.parentNode.replaceChild(span, textNode);

    // Map에 span 저장 (나중에 블러 해제용)
    textNodeMap.set(id, span);

    textNodes.push({
      id: id,
      content: span.textContent!,
    });
  }

  // 결과 배열 오름차순으로
  textNodes.reverse();

  return textNodes;
}
