// src/content/textFilter/findTextNodes.ts

import { textNodeMap } from './store';
import type { TextNodeInfo } from './type';
// import { startContentObserver } from './contentObserver';

import '../../styles/global.css';

// 전역 카운터 -> id 할당 위함
let nodeCounter = 0;
// 지연 로딩되는 노드만 처리하기 위해 이미 처리된 노드를 추적
const processedNodes = new WeakSet<Node>();

export function blurAllTextAndExtract(): TextNodeInfo[] {
  const initialNodes = extractCurrentTextNodes();
  // startContentObserver();
  return initialNodes;
}

export function extractCurrentTextNodes(): TextNodeInfo[] {
  const textNodes: TextNodeInfo[] = [];
  const collectedNodes: Text[] = [];

  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    (node) => {
      if (
        node !== null &&
        node.parentElement &&
        node.parentElement.tagName !== 'SCRIPT' &&
        node.parentElement.tagName !== 'STYLE' &&
        node.parentElement.tagName !== 'BUTTON' &&
        node.parentElement.tagName !== 'I' &&
        typeof node.textContent === 'string' &&
        node.textContent.trim() &&
        isNaN(Number(node.textContent)) &&
        !processedNodes.has(node) // 이미 처리된 노드는 제외
      ) {
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_REJECT;
    },
  );

  let node;

  while ((node = walker.nextNode())) {
    collectedNodes.push(node as Text);
  }

  console.log('[TEXT FILTER] Collected text nodes:', collectedNodes);

  // 역순으로 처리해서 DOM 인덱스 문제 방지
  for (let i = collectedNodes.length - 1; i >= 0; i--) {
    const textNode = collectedNodes[i];
    const id = `text_${++nodeCounter}`;

    const span = document.createElement('span');
    span.className = 'blur-default';
    span.textContent = textNode.textContent;
    span.dataset.textNodeId = id;

    if (!textNode.parentNode) continue;

    processedNodes.add(textNode);

    textNode.parentNode.replaceChild(span, textNode);
    textNodeMap.set(id, span);

    // 중복 처리 방지
    processedNodes.add(span);

    textNodes.push({
      id: id,
      content: span.textContent!,
    });
  }

  // 결과 배열을 오름차순으로 정렬
  textNodes.reverse();
  return textNodes;
}

// 디버깅용 함수들
export function getCurrentNodeCounter(): number {
  return nodeCounter;
}

export function getProcessedNodeCount(): number {
  return textNodeMap.size;
}

// 리셋 함수 (개발/테스트용)
export function resetNodeCounter(): void {
  nodeCounter = 0;
}
