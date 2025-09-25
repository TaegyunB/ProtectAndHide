// src/content/textFilter/blurFilteredTexts.ts

import type { TextAnalysisResponse, TextResult, FilteredIndex } from './type';
import { textNodeMap } from './store';

// 블러 처리 메인 함수
export function processBlurResults(response: TextAnalysisResponse) {
  console.log('[BLUR] 블러 처리 시작, 결과 개수:', response.results.length);

  response.results.forEach((result) => {
    const element = textNodeMap.get(result.elementId);
    if (!element) {
      console.warn(`[BLUR] 요소를 찾을 수 없음: ${result.elementId}`);
      return;
    }

    applyBlurToElement(element, result);
  });

  console.log('[BLUR] 블러 처리 완료');
}

// 개별 요소에 블러 처리 적용
function applyBlurToElement(element: HTMLSpanElement, result: TextResult) {
  const originalText = element.textContent || '';

  if (result.filteredIndexes.length === 0) {
    console.log(`[BLUR] ${result.elementId}: 필터링 대상 없음`);
    return;
  }

  // 모든 filteredIndex가 start == 0, end == 0인지 확인 -> 전체 블러 처리
  const isFullBlur = result.filteredIndexes.every(
    (index) => index.start === 0 && index.end === 0,
  );

  if (isFullBlur) {
    // 전체 텍스트 블러 처리
    applyFullBlur(element, result.elementId);
  } else {
    // 부분 블러 처리
    applyPartialBlur(
      element,
      originalText,
      result.filteredIndexes,
      result.elementId,
    );
  }
}

// 전체 텍스트 블러 처리
function applyFullBlur(element: HTMLSpanElement, elementId: string) {
  element.style.filter = 'blur(4px)';
  element.classList.add('cv-blur-full');
  console.log(`[BLUR] ${elementId}: 전체 블러 적용`);
}

// 부분 블러 처리
function applyPartialBlur(
  element: HTMLSpanElement,
  originalText: string,
  filteredIndexes: FilteredIndex[],
  elementId: string,
) {
  // start 기준 오름차순
  // const sortedIndexes = [...filteredIndexes].sort((a, b) => a.start - b.start);

  // HTML 문자열 생성
  let html = '';
  let lastEnd = 0;

  filteredIndexes.forEach((index) => {
    // 블러 처리 전 일반 텍스트
    if (lastEnd < index.start) {
      html += escapeHtml(originalText.slice(lastEnd, index.start));
    }

    // 블러 처리할 텍스트
    const blurText = originalText.slice(index.start, index.end + 1);
    html += `<span class="cv-blur-partial" style="filter: blur(4px); background: rgba(0,0,0,0.1); border-radius: 2px;">${escapeHtml(
      blurText,
    )}</span>`;

    lastEnd = index.end + 1;
  });

  // 마지막 남은 일반 텍스트
  if (lastEnd < originalText.length) {
    html += escapeHtml(originalText.slice(lastEnd));
  }

  element.innerHTML = html;
  console.log(
    `[BLUR] ${elementId}: 부분 블러 적용 (${filteredIndexes.length}개 구간)`,
  );
}

// HTML 이스케이프
function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// 블러 해제 함수
export function removeBlur(elementId: string) {
  const element = textNodeMap.get(elementId);
  if (!element) return;

  element.style.filter = '';
  element.classList.remove('cv-blur-full', 'cv-blur-partial');

  // 부분 블러였다면 innerHTML을 원래 텍스트로 복원
  if (element.innerHTML.includes('cv-blur-partial')) {
    element.innerHTML = element.textContent || '';
  }

  console.log(`[BLUR] ${elementId}: 블러 해제`);
}

// 전체 블러 해제
export function removeAllBlur(response: TextAnalysisResponse) {
  textNodeMap.forEach((_element, elementId) => {
    if (response.results.find((res) => res.elementId === elementId))
      removeBlur(elementId);
  });
  console.log('[BLUR] 모든 블러 해제');
}
