// src/content/ipc/emits.ts
import type { IpcEnvelope, AnalyzeTextBatch, ReqId } from "../../types/realtime";
import { IPC_TOPICS } from "./events";

let port: chrome.runtime.Port | null = null;
export function connectBridge() {
  if (port) return port;
  port = chrome.runtime.connect({ name: "cv-content" });
  return port;
}
export function emitTextBatch(items: AnalyzeTextBatch, reqId?: ReqId) {
  const p = connectBridge();
  const msg: IpcEnvelope<typeof IPC_TOPICS.TEXT_BATCH, AnalyzeTextBatch> = {
    topic: IPC_TOPICS.TEXT_BATCH,
    data: items,
    reqId,
  };
  p.postMessage(msg);
}
