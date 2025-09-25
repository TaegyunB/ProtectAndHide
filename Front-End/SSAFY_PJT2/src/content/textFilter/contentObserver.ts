// src/content/textFilter/contentObserver.ts

import { extractCurrentTextNodes } from './findTextNodes';
import { sendTextNodesToServer } from './socketText';

let observer: MutationObserver | null = null;
let debounceTimer: number = 0;

export function startContentObserver() {
  if (observer) return;

  observer = new MutationObserver(() => {
    clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(processNewContent, 1000);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

function processNewContent() {
  const newNodes = extractCurrentTextNodes();
  if (newNodes.length > 0) {
    sendTextNodesToServer(newNodes);
  }
}

export function stopContentObserver() {
  observer?.disconnect();
  observer = null;
}
