// src/offscreen/offscreen.ts
import type {
  IpcEnvelope,
  ImageBatchPayload,
  ImageDecisionPayload,
  TextAnalysisRequest,
  TextAnalysisResponse,
} from '../types/realtime';
import { IPC_TOPICS } from '../content/ipc/events';
import { websocket } from './ws/socket';

// 타입 정의들
interface SocketClient {
  id?: string;
  io?: {
    engine?: {
      id?: string;
    };
  };
  emit: (
    event: string,
    data?: unknown,
    callback?: (ack: unknown) => void,
  ) => void;
  on: (event: string, callback: (data?: unknown) => void) => void;
  once: (event: string, callback: (data: unknown) => void) => void;
  off: (event: string, callback?: (data: unknown) => void) => void;
}

interface ErrorSocketDto {
  isError: true;
  errorCode: string;
  message: string;
}

interface ConnectError {
  message?: string;
}

interface RuntimeMessage {
  topic: 'OFFSCREEN:SOCKET_EMIT';
  event: string;
  data: unknown;
  timeoutMs?: number;
}

interface SocketEmitResponse {
  ok: boolean;
  note: string;
}

interface SettingsAckMessage {
  topic: 'OFFSCREEN:SETTINGS_ACK';
  data: unknown;
}

interface SettingsErrorMessage {
  topic: 'OFFSCREEN:SETTINGS_ERROR';
  data: unknown;
}

interface GenericErrorMessage {
  topic: 'OFFSCREEN:GENERIC_ERROR';
  error: string;
  event: string;
}

interface GenericAckMessage {
  topic: 'OFFSCREEN:GENERIC_ACK';
  event: string;
  data: unknown;
}

declare global {
  interface Window {
    sio: SocketClient;
    sioPing: (note?: string) => void;
  }
}

const sio: SocketClient = websocket as SocketClient;

window.sio = sio;
window.sioPing = (note = 'manual') => sio.emit('ping', { note, t: Date.now() });

// ---- Offscreen 시작 ----
console.log('[OFF] loaded');

// ==== primaryCategory 트래커 ====
type DecisionItem = {
  elementId: string;
  shouldBlur: boolean;
  primaryCategory?: string;
};

const categoryStats = new Map<string, number>();

function trackCategories(items: DecisionItem[] | undefined | null) {
  if (!Array.isArray(items)) return;
  for (const it of items) {
    const c = (it as any)?.primaryCategory;
    if (!c) continue;
    categoryStats.set(c, (categoryStats.get(c) ?? 0) + 1);
  }
}

// 콘솔/스크립트에서 부르기 쉽게 window에 헬퍼 노출
Object.assign(window as any, {
  cvListCategories: () => {
    const list = [...categoryStats.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
    console.table(list);
    return list;
  },
  cvClearCategories: () => {
    categoryStats.clear();
    console.log('[OFF] categoryStats cleared');
  },
}) as any;

// 서버 ACK → ImageDecisionPayload 형태로 정규화
function normalizeImageAck(
  ack: any,
  reqId?: string,
): {
  results: Array<{
    elementId: string;
    shouldBlur: boolean;
    confidence?: number;
    primaryCategory?: string;
  }>;
  reqId?: string;
} {
  if (!ack) return { results: [], reqId };
  // 1) { results: [...] } 형태
  if (Array.isArray(ack.results)) {
    return { results: ack.results as any, reqId: (ack as any).reqId ?? reqId };
  }
  // 2) 배열 자체로 오는 형태
  if (Array.isArray(ack)) {
    return { results: ack as any, reqId };
  }
  // 3) 알 수 없으면 빈 결과
  return { results: [], reqId };
}

// BG(Service Worker) 포트 연결
const bgPort = chrome.runtime.connect({ name: 'cv-offscreen' });
console.log('[OFF] connected to BG port');
bgPort.postMessage({ type: 'offscreen_loaded' });

// BG로 메시지 중계 (필요 시 tabId도 함께 전달해 BG가 해당 탭으로 라우팅 가능)
function relayToBG(topic: IpcEnvelope['topic'], data: unknown, tabId?: number) {
  const env: IpcEnvelope = { topic, data };
  if (tabId != null) (env as any).tabId = tabId;
  bgPort.postMessage(env);
}

/**
 * reqId -> tabId 매핑
 * - content에서 올라온 배치(reqId 포함)가 어느 탭에서 온 건지 기억
 * - 서버 decisions 응답에 reqId가 그대로 오므로, 그걸로 역매핑해서 해당 탭으로만 전달
 */
const reqTab = new Map<string, number>();

// ---------- Socket.IO wiring (emit/on) ----------
sio.on('connect', () => {
  const id = sio.id || sio.io?.engine?.id || '(no-id)';
  console.log('[OFF] Socket.IO connected', id);
});

sio.on('connect_error', (err: unknown) => {
  const error = err as ConnectError;
  console.error('[OFF] socket connect_error:', error?.message || err);
});

sio.on('reconnect', (n: unknown) => {
  console.log('[OFF] socket reconnect attempt:', n);
});

// 서버 → 오프스크린 → BG
sio.on('pong', (d: unknown) => {
  console.log('[OFF] PONG', d);
  relayToBG('OFFSCREEN:PONG', d);
});

sio.on('config', (cfg: unknown) => relayToBG('OFFSCREEN:CONFIG', cfg));

sio.on('decisions', (payload: unknown) => {
  const decisionsPayload = payload as DecisionsPayload & { reqId?: string };
  let tabId: number | undefined;

  if (decisionsPayload?.reqId && reqTab.has(decisionsPayload.reqId)) {
    tabId = reqTab.get(decisionsPayload.reqId);
    reqTab.delete(decisionsPayload.reqId);
  }

  console.log(
    `[OFF] decisions 수신: targets=${
      decisionsPayload?.targets?.length ?? 0
    } reqId=${decisionsPayload?.reqId}`,
  );
  relayToBG('OFFSCREEN:DECISIONS', decisionsPayload, tabId);
});


// ====== 핵심 추가: SETTINGS 업데이트 릴레이 ======
chrome.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
  const message = msg as RuntimeMessage;

  if (!message || message.topic !== 'OFFSCREEN:SOCKET_EMIT') return;

  const { event, data, timeoutMs = 7000 } = message;

  // settings-update: 서버가 별도 이벤트로 응답하므로 ACK 콜백을 쓰지 않는다.
  if (event === 'settings-update') {
    let settled = false;

    const onSuccess = (payload: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();

      const successMessage: SettingsAckMessage = {
        topic: 'OFFSCREEN:SETTINGS_ACK',
        data: payload,
      };
      chrome.runtime.sendMessage(successMessage);
    };

    const onError = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();

      const errorMessage: SettingsErrorMessage = {
        topic: 'OFFSCREEN:SETTINGS_ERROR',
        data: err,
      };
      chrome.runtime.sendMessage(errorMessage);
    };

    const cleanup = () => {
      sio.off('setting-updated', onSuccess);
      sio.off('settings-updated', onSuccess);
      sio.off('error', onError);
      clearTimeout(timer);
    };

    // 서버가 둘 중 하나로 성공을 알려줄 수 있음
    sio.once('setting-updated', onSuccess);
    sio.once('settings-updated', onSuccess);
    // 서버 표준 에러 이벤트
    sio.once('error', onError);

    const timer = setTimeout(() => {
      const timeoutError: ErrorSocketDto = {
        isError: true,
        errorCode: 'CL108',
        message: 'Timeout waiting for settings-updated',
      };
      onError(timeoutError);
    }, timeoutMs);

    try {
      sio.emit('settings-update', data);
    } catch (e) {
      const error = e as Error;
      const socketError: ErrorSocketDto = {
        isError: true,
        errorCode: 'SO101',
        message: error?.message || 'Socket emit failed',
      };
      onError(socketError);
    }

    // sendMessage 콜백 기대를 충족시켜 콘솔 경고 방지
    const response: SocketEmitResponse = {
      ok: true,
      note: 'deferred-by-server-event',
    };
    sendResponse?.(response);
    return true; // async
  }

  // ====== 일반 이벤트 기본 처리 (ACK 콜백 사용) ======
  let settled = false;
  const timer = setTimeout(() => {
    if (!settled) {
      settled = true;
      const errorMessage: GenericErrorMessage = {
        topic: 'OFFSCREEN:GENERIC_ERROR',
        error: 'Timeout waiting for ACK',
        event,
      };
      chrome.runtime.sendMessage(errorMessage);
    }
  }, timeoutMs);

  try {
    sio.emit(event, data, (ack: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      const ackMessage: GenericAckMessage = {
        topic: 'OFFSCREEN:GENERIC_ACK',
        event,
        data: ack,
      };
      chrome.runtime.sendMessage(ackMessage);
    });
  } catch (e) {
    if (!settled) {
      settled = true;
      clearTimeout(timer);
      const error = e as Error;

      const errorMessage: GenericErrorMessage = {
        topic: 'OFFSCREEN:GENERIC_ERROR',
        event,
        error: error?.message || String(e),
      };
      chrome.runtime.sendMessage(errorMessage);
    }
  }

  const response: SocketEmitResponse = {
    ok: true,
    note: 'ack-will-arrive-async',
  };
  sendResponse?.(response);
  return true; // async
sio.on('config', (cfg: any) => relayToBG('OFFSCREEN:CONFIG', cfg));

// ---------- reqId → tabId 매핑 ----------

type Track = { tabId: number; expected: number; got: number };
const reqTrack = new Map<string, Track>();

function pickTabIdFromReqId(reqId?: string): number | undefined {
  if (!reqId) return undefined;
  const t = reqTrack.get(reqId);
  if (!t) return undefined;
  t.got += 1;
  if (t.got >= t.expected) reqTrack.delete(reqId);
  else reqTrack.set(reqId, t);
  return t.tabId;
}

function dataUrlToArrayBuffer(url: string): ArrayBuffer | null {
  try {
    // data:[<mime>][;base64],<data>
    const m = url.match(/^data:([^;,]+)?(;base64)?,(.*)$/);
    if (!m) return null;
    const isBase64 = !!m[2];
    const dataPartRaw = m[3];

    if (isBase64) {
      // ⚠️ base64 파트는 percent-decoding 하지 말 것
      const bin = atob(dataPartRaw);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    } else {
      // URL-encoded raw text → UTF-8 bytes
      const decoded = decodeURIComponent(dataPartRaw);
      return new TextEncoder().encode(decoded).buffer;
    }
  } catch {
    return null;
  }
}

// === 유틸: Blob/URL → ArrayBuffer ===
async function fetchBinary(url?: string): Promise<ArrayBuffer | null> {
  if (!url) return null;

  // 1) data: 즉시 디코드
  if (url.startsWith('data:')) {
    return dataUrlToArrayBuffer(url);
  }

  // 2) blob: 은 원 페이지 컨텍스트의 Blob URL이라 offscreen에서 접근 불가 → 스킵
  if (url.startsWith('blob:')) {
    return null;
  }

  // 3) 일반 https/http
  try {
    const res = await fetch(url, { mode: 'cors' }); // cors 기본
    if (!res.ok) return null;
    // 일부 서버는 CORS를 안 열어줘서 읽을 수 없음(opaque). 그땐 null 처리
    // (no-cors는 바디 읽을 수 없으니 의미 없음)
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

const ensureArrayBuffer = (x: ArrayBuffer | Blob): Promise<ArrayBuffer> =>
  x instanceof ArrayBuffer ? Promise.resolve(x) : x.arrayBuffer();

function headHex(ab: ArrayBuffer, n = 8) {
  const u8 = new Uint8Array(ab, 0, Math.min(n, ab.byteLength));
  return Array.from(u8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');
}

// ---------- BG → 서버 ----------
bgPort.onMessage.addListener(async (msg: IpcEnvelope & { tabId?: number }) => {
  if (!msg || typeof msg.topic !== 'string') return;

  switch (msg.topic) {
    case IPC_TOPICS.TEXT_BATCH: {
      const payload = msg.data as TextAnalysisRequest;
      const reqId = (payload as any)?.reqId as string | undefined;
      if (msg.tabId != null && reqId) {
        reqTrack.set(reqId, { tabId: msg.tabId, expected: 1, got: 0 });
      }

      console.log('[OFF] → text-analysis', {
        count: payload?.items?.length ?? 0,
        reqId,
        tabId: msg.tabId,
      });

      console.log('[OFF] → text-analysis PAYLOAD', {
        count: payload?.items?.length ?? 0,
        approxBytes: (() => {
          try {
            return new Blob([JSON.stringify(payload)]).size;
          } catch {
            return 0;
          }
        })(),
        firstItem: payload?.items?.[0], // ← 첫 원소 미리보기
        sample3: payload?.items?.slice(0, 3), // ← 앞 3개 확인
      });

      sio.emit('text-analysis', payload);
      break;
    }

    case IPC_TOPICS.IMAGE_BATCH: {
      const p = msg.data as ImageBatchPayload;

      (async () => {
        const reqId = p.reqId;

        // reqId ↔ tabId 트래킹(네 기존 로직 유지)
        if (msg.tabId != null && reqId) {
          reqTrack.set(reqId, { tabId: msg.tabId, expected: 1, got: 0 });
        }

        // 1) imageData 없으면 src로 fetch해서 채우기
        const enriched = await Promise.all(
          (p.images ?? []).map(async (it) => {
            let ab = (it as any).imageData as ArrayBuffer | Blob | undefined;
            let len =
              ab && (ab as any).byteLength != null
                ? (ab as ArrayBuffer).byteLength
                : ab && ab instanceof Blob
                ? ab.size
                : 0;

            if (!ab || len === 0) {
              const src = it.imageMetadata?.src ?? undefined;
              const fetched = await fetchBinary(src);
              if (fetched && fetched.byteLength > 0) {
                (it as any).imageData = fetched;
                (it as any).size = fetched.byteLength;
                console.log('[OFF][DEBUG] headHex', headHex(fetched, 8), src);
                console.log(
                  '[OFF] fetched thumb',
                  it.elementId,
                  headHex(fetched, 8),
                );
              } else {
                console.warn('[OFF] failed to fetch thumb', src);
              }
            }

            return it;
          }),
        );

        for (const it of enriched) {
          const raw: any = (it as any).imageData;
          const ab: ArrayBuffer =
            raw instanceof ArrayBuffer
              ? raw
              : raw instanceof Blob
              ? await ensureArrayBuffer(raw)
              : (null as any);
          if (!ab) continue;
          console.log(
            '[OFF][STEP-A] head after enrich',
            it.elementId,
            it.mimeType,
            ab?.byteLength ?? 0,
            headHex(ab, 8), // ← 여기서 04 FF D8.. 인지 FF D8.. 인지 확인
          );
        }

        // 2) usable만 추출
        const usable = enriched.filter((it) => {
          const d: any = (it as any).imageData;
          const len =
            d && d.byteLength != null
              ? d.byteLength
              : Array.isArray(d)
              ? d.length
              : typeof d === 'string'
              ? d.length
              : 0;
          return len > 16;
        });

        function guessExt(mime?: string) {
          switch (mime) {
            case 'image/jpeg':
            case 'image/jpg':
              return '.jpg';
            case 'image/png':
              return '.png';
            case 'image/webp':
              return '.webp';
            case 'image/gif':
              return '.gif';
            case 'image/bmp':
              return '.bmp';
            case 'image/tiff':
              return '.tiff';
            case 'image/x-icon':
            case 'image/vnd.microsoft.icon':
              return '.ico';
            default:
              return '';
          }
        }

        // 3) 서버 전송용: [버퍼배열] + [메타배열]로 분리
        const buffers: ArrayBuffer[] = [];
        const metas: any[] = [];

        for (const it of usable) {
          const raw: any = (it as any).imageData;
          const ab: ArrayBuffer =
            raw instanceof ArrayBuffer
              ? raw
              : raw instanceof Blob
              ? await ensureArrayBuffer(raw)
              : (null as any);
          if (!ab || ab.byteLength <= 16) continue;

          buffers.push(ab);

          const { imageData: _drop, ...meta } = it as any; // imageData 제거

          if (!meta.filename || typeof meta.filename !== 'string') {
            const ext = guessExt(meta.mimeType);
            meta.filename = `${meta.elementId}${ext || ''}`;
          }

          metas.push(meta);
        }

        const approxBytes = buffers.reduce(
          (n, ab) => n + (ab?.byteLength ?? 0),
          0,
        );

        // 디버그 로그
        console.log('[OFF] IMAGE_BATCH ready', {
          reqId,
          totalIn: p.images?.length ?? 0,
          usable: buffers.length,
          approxBytes,
          ids: metas.slice(0, 5).map((x: any) => x.elementId),
        });

        // 4) 청크로 서버에 전송 (프레임 초과 방지)
        const CHUNK = 12; // 필요시 조절
        const totalChunks = Math.max(1, Math.ceil(buffers.length / CHUNK));
        if (reqId && reqTrack.has(reqId)) {
          const tr = reqTrack.get(reqId)!;
          tr.expected = totalChunks;
          reqTrack.set(reqId, tr);
        }

        for (let i = 0; i < buffers.length; i += CHUNK) {
          const buffersChunk = buffers.slice(i, i + CHUNK);
          const metasChunk = metas.slice(i, i + CHUNK);
          const tail = {
            reqId: p.reqId,
            url: p.url,
            ts: p.ts,
            chunk: i / CHUNK,
          };

          // buffer + meta + tail 합치기
          const payload = metasChunk.map((meta, idx) => ({
            ...meta, // elementId, mimeType 등 기존 메타데이터
            imageData: buffersChunk[idx], // 매칭되는 ArrayBuffer
            reqId: tail.reqId, // reqId, url, ts, chunk 추가
          }));

          try {
            console.groupCollapsed('[OFF] IMAGE BYTES (emit preview)', {
              reqId: p.reqId,
              chunk: tail.chunk,
              count: payload.length,
            });
            payload.slice(0, 5).forEach((x, j) => {
              const ab = x.imageData as ArrayBuffer;
              const head = headHex(ab, 8);
              console.log(`#${j}`, {
                elementId: x.elementId,
                mimeType: x.mimeType,
                filename: x.filename,
                len: ab?.byteLength ?? 0,
                head,
              });
              // 간단한 시그니처 체크(경고)
              if (head.startsWith('3c 68 74 6d 6c'))
                console.warn('❗HTML 응답 의심(<html...)');
              if (head.startsWith('7b 22'))
                console.warn('❗JSON 응답 의심({")');
            });
            console.groupEnd();
          } catch (e) {
            console.warn('[OFF] emit preview log failed:', e);
          }

          console.log('final', payload);

          sio.emit('image-analysis', payload, (ack: any) => {
            try {
              // 같은 reqId를 쏜 탭으로 정확히 돌려보내기
              const tabId = pickTabIdFromReqId(p.reqId);

              // 서버 ACK을 콘텐츠가 먹을 수 있는 ImageDecisionPayload로 변환
              const decisions = normalizeImageAck(ack, p.reqId);

              trackCategories(decisions.results);

              console.log('응답', ack);

              // console.log('[OFF] server-ack for image-analysis', {
              //   reqId: decisions.reqId,
              //   count: decisions.results?.length ?? 0,
              //   preview: (decisions.results || []).slice(0, 5).map(r => r.elementId),
              // });

              // ✅ BG → CONTENT 즉시 전파 → applyImageDecisions()가
              //    로딩 오버레이 제거 + 블러/해제까지 모두 처리!
              relayToBG(IPC_TOPICS.IMAGE_RESULTS, decisions, tabId);
            } catch (e) {
              console.warn('[OFF] image-analysis ack handling failed:', e);
            }
          });
        }
      })();

      break;
    }
    default: {
      break;
    }
  }
});

// ====== 핵심 추가: SETTINGS 업데이트 릴레이 ======
// commitSettings.ts 는 chrome.runtime.sendMessage({ topic: 'OFFSCREEN:SOCKET_EMIT', event, data }) 를 호출함.
// 여기서 'settings-update'는 ACK 콜백이 아니라 서버 푸시 이벤트로 처리한다.
chrome.runtime.onMessage.addListener((msg: any, _sender, sendResponse) => {
  if (!msg || msg.topic !== 'OFFSCREEN:SOCKET_EMIT') return;

  const { event, data, timeoutMs = 7000 } = msg;

  // settings-update: 서버가 별도 이벤트("setting-updated"/"settings-updated")로 응답하므로,
  // emit ACK 콜백을 쓰지 않는다.
  if (event === 'settings-update') {
    let settled = false;

    const onSuccess = (payload: any) => {
      if (settled) return;
      settled = true;
      cleanup();
      chrome.runtime.sendMessage({
        topic: 'OFFSCREEN:SETTINGS_ACK',
        data: payload,
      });
    };

    const onError = (err: any) => {
      if (settled) return;
      settled = true;
      cleanup();
      chrome.runtime.sendMessage({
        topic: 'OFFSCREEN:SETTINGS_ERROR',
        data: err,
      });
    };

    const cleanup = () => {
      sio.off('setting-updated', onSuccess);
      sio.off('settings-updated', onSuccess);
      sio.off('error', onError);
      clearTimeout(timer);
    };

    // 서버가 둘 중 하나로 성공을 알려줄 수 있음
    sio.once('setting-updated', onSuccess);
    sio.once('settings-updated', onSuccess);
    // 서버 표준 에러 이벤트 (ErrorSocketDto: { isError, errorCode, message })
    sio.once('error', onError);

    const timer = setTimeout(() => {
      onError({
        isError: true,
        errorCode: 'CL108',
        message: 'Timeout waiting for settings-updated',
      });
    }, timeoutMs);

    try {
      sio.emit('settings-update', data);
    } catch (e: any) {
      onError({
        isError: true,
        errorCode: 'SO101',
        message: e?.message || 'Socket emit failed',
      });
    }

    // sendMessage 콜백 기대를 충족시켜 콘솔 경고 방지
    sendResponse?.({ ok: true, note: 'deferred-by-server-event' });
    return true; // async
  }

  // ====== 일반 이벤트 기본 처리 (ACK 콜백 사용) ======
  let settled = false;
  const timer = setTimeout(() => {
    if (!settled) {
      settled = true;
      chrome.runtime.sendMessage({
        topic: 'OFFSCREEN:GENERIC_ERROR',
        error: 'Timeout waiting for ACK',
        event,
      });
    }
  }, timeoutMs);

  try {
    sio.emit(event, data, (ack: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.runtime.sendMessage({
        topic: 'OFFSCREEN:GENERIC_ACK',
        event,
        data: ack,
      });
    });
  } catch (e: any) {
    if (!settled) {
      settled = true;
      clearTimeout(timer);
      chrome.runtime.sendMessage({
        topic: 'OFFSCREEN:GENERIC_ERROR',
        event,
        error: e?.message || String(e),
      });
    }
  }

  sendResponse?.({ ok: true, note: 'ack-will-arrive-async' });
  return true; // async
});

// 포트 끊김 대비
bgPort.onDisconnect.addListener(() => {
  console.warn('[OFF] BG port disconnected');
});

// ---------- 서버 → BG ----------
sio.on(
  'text-analysis:result',
  (data: TextAnalysisResponse & { reqId?: string }) => {
    const total = data?.results?.length ?? 0;
    const preview = (data?.results ?? []).slice(0, 5).map((r) => r.elementId);
    const tabId = pickTabIdFromReqId(data?.reqId);

    console.log('[OFF] ← text-analysis:result', {
      total,
      preview,
      reqId: data?.reqId,
      tabId,
    });

    console.log('[OFF] ← text-analysis:result RAW', data); // 추가

    try {
      if (Array.isArray((data as any)?.results)) {
        console.groupCollapsed('[OFF] text-analysis:result items');
        (data as any).results.forEach((r: any, i: number) => {
          const ranges = Array.isArray(r.filteredIndexes)
            ? r.filteredIndexes.map((x: any) => ({
                start: x.start,
                end: x.end,
                matchText: x.matchText,
              }))
            : [];
          console.log(`[OFF]   #${i}`, {
            elementId: r.elementId,
            originalLength: r.originalLength,
            rangesCount: ranges.length,
            ranges,
            processedAt: r.processedAt,
            processingTime: r.processingTime,
          });
        });
        console.groupEnd();
      }
    } catch (e) {
      console.warn('[OFF] item logging failed:', e);
    }

    relayToBG(IPC_TOPICS.DECISIONS, data, tabId);
  },
);

sio.on('image-analysis', (data: ImageDecisionPayload & { reqId?: string }) => {
  const tabId = pickTabIdFromReqId(data?.reqId); // ← 추가
  console.log('[OFF] ← image-analysis:result', {
    total: Array.isArray((data as any)?.results)
      ? (data as any).results.length
      : 0,
    reqId: data?.reqId,
    tabId,
  });
  relayToBG(IPC_TOPICS.IMAGE_RESULTS, data, tabId); // ← tabId 전달!
});

// ---- 유틸 ----
export function ping() {
  sio.emit('ping', { t: Date.now() });
}

bgPort.onDisconnect.addListener(() => {
  console.warn('[OFF] BG port disconnected');
});

(sio as any).onAny?.((event: string, ...args: any[]) => {
  console.log('[OFF] onAny:', event, args?.[0]?.reqId, args?.[0]);
});
