// src/content/text/collectOnce.ts
// 역할: indexMap로 AnalyzeTextItem[] 만들고, realtime 스펙의 TextBatchPayload로 감싸서 emitTextBatch 호출.
// 페이지 로딩 시 한 번 데이터 전송하는 것 테스트 용.

import type { AnalyzeTextBatch, ReqId } from "../../types/realtime";
import { buildItems } from "./indexMap";
import { emitTextBatch } from "../ipc/emits";

/** 페이지 로딩 시점에 한 번 호출: 텍스트 수집 → 서버로 전송 */
export function collectOnce() {
  const items: AnalyzeTextBatch = buildItems();
  const reqId: ReqId = `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  console.log("[TEXT:collectOnce] sending TEXT_BATCH (array)", {
    reqId, count: items.length, url: location.href
  });

  // 🔎 디버그: 전역 저장 + 표로 요약 출력
  (window as any).__cvLastBatch = items;
  console.log("[DEBUG] __cvLastBatch (full array)", items);
  console.table(
    items.slice(0, 50).map((it, i) => ({
      i,
      elementId: it.elementId,
      tag: it.elementMetadata.tagName,
      len: it.content.length,
      text: it.content.replace(/\s+/g, " "),
    }))
  );


  // 서버에 Socket.IO 'analyze_text'로 전송
  emitTextBatch(items, reqId);
}