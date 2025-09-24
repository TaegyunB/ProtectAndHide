// // src/content/ipc/events.ts
// import type { IpcTopic } from "../../types/realtime";

// export const IPC_TOPICS: Record<string, IpcTopic> = {
//   TEXT_BATCH: "CONTENT:TEXT_BATCH",
//   DECISIONS: "OFFSCREEN:DECISIONS",
//   PONG: "OFFSCREEN:PONG",
//   CONFIG: "OFFSCREEN:CONFIG",
//   IMAGE_BATCH: "CONTENT:IMAGE_BATCH",        // content → offscreen(→ 서버)
//   IMAGE_RESULTS: "OFFSCREEN:IMAGE_RESULTS",  // offscreen → content
// };

// src/content/ipc/events.ts

export const IPC_TOPICS = {
  TEXT_BATCH: "CONTENT:TEXT_BATCH",
  DECISIONS: "OFFSCREEN:DECISIONS",
  PONG: "OFFSCREEN:PONG",
  CONFIG: "OFFSCREEN:CONFIG",
  IMAGE_BATCH: "CONTENT:IMAGE_BATCH",        // content → offscreen(→ 서버)
  IMAGE_RESULTS: "OFFSCREEN:IMAGE_RESULTS",  // offscreen → content
} as const;

// 🔥 여기서 바로 타입 뽑아내면 끝!
export type IpcTopic = typeof IPC_TOPICS[keyof typeof IPC_TOPICS];
