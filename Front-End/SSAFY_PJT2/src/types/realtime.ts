// src/types/realtime.ts
export type ReqId = string;

export type IpcTopic =
  | "CONTENT:TEXT_BATCH"   // content → offscreen(→ 서버)
  | "OFFSCREEN:DECISIONS"  // offscreen → content
  | "OFFSCREEN:PONG"
  | "OFFSCREEN:CONFIG";

export type AnalyzeTextItem = { 
  elementId: string; 
  content: string; // innerText 원문(최대 10,000자) 
  pageUrl: string; 
  elementMetadata: { 
    elementId: string; // 안정키 중복 기재 \
    tagName: string; 
  }; 
};

// 서버로 보내는 실제 페이로드 = "아이템 배열" 자체 
export type AnalyzeTextBatch = AnalyzeTextItem[];

// --- 새 인덱스 기반 타입 ---
export type FilteredIndex = {
  start: number;        // inclusive
  end: number;          // exclusive
  type: string;         // 예: "VI", "IN"
  confidence?: number;
};

export type TextAnalysisResult = {
  elementId: string;
  filteredIndexes: FilteredIndex[];
  originalLength: number;
  processedAt: string;      // ISO8601
  processingTime: number;   // ms
};

export type DecisionsIndexPayload = {
  processingTime: number;   // 배치 총 처리 시간(ms)
  processedAt: string;      // ISO8601
  results: TextAnalysisResult[];
  reqId?: ReqId;            // offscreen에서 탭 라우팅하려면 유지 (선택)
};

export type IpcEnvelope<Topic extends IpcTopic = IpcTopic, T = unknown> = {
  topic: Topic;
  data?: T;
  tabId?: number;
  reqId?: ReqId;
};
