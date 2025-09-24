// src/types/realtime.ts
export type ReqId = string;

export type IpcTopic =
  | "CONTENT:TEXT_BATCH"   // content → offscreen(→ 서버)
  | "OFFSCREEN:DECISIONS"  // offscreen → content
  | "OFFSCREEN:PONG"
  | "OFFSCREEN:CONFIG"
  | "CONTENT:IMAGE_BATCH"        // content → offscreen(→ 서버)
  | "OFFSCREEN:IMAGE_RESULTS"


export type IpcEnvelope<Topic extends IpcTopic = IpcTopic, T = unknown> = {
  topic: Topic;
  data?: T;
  tabId?: number;
  reqId?: ReqId;
};


// 이미지
export type ImageItem = {
  elementId: string;
  mimeType: string;
  size: number;               // bytes (<= 1MB로 맞춰 전송)
  pageUrl: string;
  imageMetadata: {
    width: number;
    height: number;
    alt?: string | null;
    src?: string | null;
  };
  binary: ArrayBuffer;
};

export type ImageBatchPayload = {
  url: string;
  ts: number;
  reqId: ReqId;
  images: ImageItem[];
  // ArrayBuffer[] 는 IPC로 같이 보냄
};

export type ImageDecisionItem = {
  elementId: string;
  shouldBlur: boolean;
  confidence: number;
  primaryCategory?: "CR" | "AC" | "HO" | "GO" | "SE" | null;
};

export type ImageDecisionPayload = {
  processingTime: number;     // ms
  processedAt: string;        // ISO8601 (UTC)
  results: ImageDecisionItem[];
};


//텍스트
export type TextAnalysisItem = {
  elementId: string;
  content: string;
  pageUrl: string;
  elementMetadata: {
    tagName: string;
  };
};

export type TextAnalysisRequest = {
  items: TextAnalysisItem[];
  reqId?: string;     // ← 추가: 라우팅/디버깅용
  ts?: number;        // ← 추가: 디버깅용(보낸 시각)
  url?: string;       // ← 추가: 페이지 URL
};

export type FilteredIndex = {
  start: number;
  end: number;
  type: "IN" | "PO" | "AD" | "SE" | "VI";
  confidence: number; // 0.0 ~ 1.0
};

export type TextAnalysisResultItem = {
  elementId: string;
  filteredIndexes: FilteredIndex[];
  originalLength: number;
  processedAt: string;   // ISO8601 (UTC)
  processingTime: number; // ms
};

// export type TextAnalysisResponse = {
//   processingTime: number; // ms (배치 총합)
//   processedAt: string;    // ISO8601 (UTC)
//   results: TextAnalysisResultItem[];
// };

export type TextAnalysisResponse = {
  results: Array<{
    elementId: string;
    originalLength: number;
    filteredIndexes: Array<{ start: number; end: number; matchText?: string }>;
    processedAt?: number;
    processingTime?: number;
  }>;
  reqId?: string;     // ← 추가: 라우팅 위해 그대로 되돌려 받음
  processedAt?: number;
  processingTime?: number;
};