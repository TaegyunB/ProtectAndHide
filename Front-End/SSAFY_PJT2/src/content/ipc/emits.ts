<<<<<<< HEAD
import type { IpcEnvelope } from "../../types/realtime";
import type { TextAnalysisRequest, ImageBatchPayload } from "../../types/realtime";
import { IPC_TOPICS } from "./events";

let port: chrome.runtime.Port | null = null;

=======
// // src/content/ipc/emits.ts
// import { IPC_TOPICS } from "./events";
// import type { IpcEnvelope, TextBatchPayload } from "../../types/realtime";

// let port: chrome.runtime.Port | null = null;

// export function connectBridge() {
//   if (port) return port;
//   port = chrome.runtime.connect({ name: "cv-content" });
//   return port;
// }

// export function emitTextBatch(batch: TextBatchPayload) {
//   const p = connectBridge();
//   const msg: IpcEnvelope<typeof IPC_TOPICS.TEXT_BATCH, TextBatchPayload> = {
//     topic: IPC_TOPICS.TEXT_BATCH,
//     data: batch,
//   };
//   p.postMessage(msg);
// }


// src/content/ipc/emits.ts
import type { IpcEnvelope, TextBatchPayload } from "../../types/realtime";
import { IPC_TOPICS } from "./events";

let port: chrome.runtime.Port | null = null;
>>>>>>> 843ef94a2958cd20dddea033e7104b15d4f89498
export function connectBridge() {
  if (port) return port;
  port = chrome.runtime.connect({ name: "cv-content" });
  return port;
}
<<<<<<< HEAD

/** 텍스트 배치 전송 (content → offscreen → 서버) */
export function emitTextAnalysis(payload: TextAnalysisRequest) {
  const p = connectBridge();
  const msg: IpcEnvelope<typeof IPC_TOPICS.TEXT_BATCH, TextAnalysisRequest> = {
    topic: IPC_TOPICS.TEXT_BATCH,
    data: payload,
  };
  p.postMessage(msg);
}

export function emitImageBatch(payload: ImageBatchPayload) {
  const p = connectBridge();
  const msg: IpcEnvelope<typeof IPC_TOPICS.IMAGE_BATCH, ImageBatchPayload> = {
    topic: IPC_TOPICS.IMAGE_BATCH,
    data: payload,
=======
export function emitTextBatch(batch: TextBatchPayload) {
  const p = connectBridge();
  const msg: IpcEnvelope<typeof IPC_TOPICS.TEXT_BATCH, TextBatchPayload> = {
    topic: IPC_TOPICS.TEXT_BATCH,
    data: batch,
>>>>>>> 843ef94a2958cd20dddea033e7104b15d4f89498
  };
  p.postMessage(msg);
}
