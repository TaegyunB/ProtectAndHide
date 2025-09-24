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

export type DecisionSentence = {
  elementId: string;
  selector: string;
  sentence: string;             // 블러 처리할 "문장" 원문
  reason?: string;              // ex) "matched: 병원"
};

export type DecisionsPayload = {
  url: string;
  reqId: ReqId;
  targets: DecisionSentence[];  // 문장 단위 타깃들
};

export type IpcEnvelope<Topic extends IpcTopic = IpcTopic, T = unknown> = {
  topic: Topic;
  data?: T;
  tabId?: number;
  reqId?: ReqId;
};
