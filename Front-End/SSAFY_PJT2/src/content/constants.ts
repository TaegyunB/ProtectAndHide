// 텍스트 처리 관련 공통 상수

/** 디버그 로그 온/오프 (콘솔에 파이프라인 단계별 로그 출력) */
export const DEBUG_TEXT = true;

/** 전송 텍스트 최대 길이 (innerText 기준) — 서버 제약 10,000자 */
export const TEXT_MAX = 10_000;

/**
 * 보이는 요소만 전송할지 여부.
 * - true: display:none/visibility:hidden/opacity:0/크기 0 → 제외
 * - false: 가시성 무시(숨겨진 텍스트까지 전부 보냄) — 일반적으로 비권장
 */
export const VISIBLE_ONLY = true;

/** 수집에서 제외할 태그 목록 (텍스트 분석에 무의미하거나 부작용 큰 것들) */
export const SKIP_TAGS = new Set<string>([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "IFRAME",
  "META",
  "LINK",
  "INPUT",
  "TEXTAREA",
  "SELECT",
]);