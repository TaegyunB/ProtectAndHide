// src/offscreen/offscreen.ts
import type {
  IpcEnvelope,
  TextBatchPayload,
  DecisionsPayload,
} from '../types/realtime';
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

// ---- Offscreen: maintain WS & relay batches + ping/pong ----
console.log('[OFF] loaded');

// BG(Service Worker)와 포트 연결, BG를 통해 들어오는 포트(탭별로 여러 개)와도 통신 가능
const port = chrome.runtime.connect({ name: 'cv-offscreen' });
console.log('[OFF] connected to BG port');
port.postMessage({ type: 'offscreen_loaded' });

// BG로 메시지 중계 (필요 시 tabId도 함께 전달해 BG가 해당 탭으로 라우팅 가능)
function relayToBG(topic: IpcEnvelope['topic'], data: unknown, tabId?: number) {
  const env: IpcEnvelope & { tabId?: number } = { topic, data };
  if (tabId != null) env.tabId = tabId;
  port.postMessage(env);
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

// BG(=content에서 올라온 배치) → 서버로 전달
port.onMessage.addListener((msg: IpcEnvelope & { tabId?: number }) => {
  if (msg.topic === 'CONTENT:TEXT_BATCH') {
    const batch = msg.data as TextBatchPayload;
    if (msg.tabId != null && batch?.reqId) {
      reqTab.set(batch.reqId, msg.tabId);
    }
    websocket.emit('analyze_text', batch);
  }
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

// 필요하면 호출해서 핑 보낼 수 있음
export function ping() {
  websocket.emit('ping', { t: Date.now() });
}

// 포트 끊김 대비
port.onDisconnect.addListener(() => {
  console.warn('[OFF] BG port disconnected');
});
