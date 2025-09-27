// src/background.ts

let isIconEnabled = true;
let isSyncEnabled = true;



type PortMap = {
  content: Map<number, chrome.runtime.Port>; // tabId -> port
  offscreen: chrome.runtime.Port | null;
};
const ports: PortMap = { content: new Map(), offscreen: null };

// 설정/라우팅 메시지에서 참조하는 키만 느슨하게 명시
type IncomingMsg = {
  topic?: string;
  reqId?: string | number;
  data?: unknown;
  error?: unknown;
  tabId?: number;
  [key: string]: unknown;
};

const updateIconVisibility = () => {
  chrome.action.enable(); // 팝업은 항상 접근 가능
  console.log(
    `[BG] 플로팅 아이콘 버튼 ${isIconEnabled ? '활성화' : '비활성화'}`,
  );
};

const performSync = async () => {
  try {
    console.log('[BG] 동기화 시작');
    const result = await chrome.storage.sync.get(null);
    console.log('[BG] 동기화된 데이터:', result);
    console.log('[BG] 동기화 완료');
  } catch (error) {
    console.error('[BG] 동기화 실패:', error);
  }
};

const loadSettingsAndUpdate = async () => {
  try {
    const result = await chrome.storage.sync.get(['settings']);
    const settings = (result as Record<string, unknown>)?.settings as
      | Record<string, unknown>
      | undefined;

    isIconEnabled = (settings?.showIcon as boolean | undefined) !== false;
    isSyncEnabled = (settings?.syncEnabled as boolean | undefined) !== false;

    updateIconVisibility();
    if (isSyncEnabled) await performSync();
  } catch (error) {
    console.error('[BG] 설정 로드 실패:', error);
    isIconEnabled = true;
    isSyncEnabled = true;
    updateIconVisibility();
  }
};

chrome.runtime.onInstalled.addListener(async () => {
  console.log('[BG] Extension installed');
  await loadSettingsAndUpdate();
  await ensureOffscreen();
});

chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes.settings) {
    const c = changes.settings as {
      newValue?: Record<string, unknown>;
      oldValue?: Record<string, unknown>;
    };
    const n = c.newValue || {};
    const o = c.oldValue || {};

    if (n.showIcon !== o.showIcon) {
      isIconEnabled = (n.showIcon as boolean | undefined) !== false;
      updateIconVisibility();
      console.log('[BG] 아이콘 설정 변경:', isIconEnabled);
    }
    if (n.syncEnabled !== o.syncEnabled) {
      isSyncEnabled = (n.syncEnabled as boolean | undefined) !== false;
      console.log('[BG] 동기화 설정 변경:', isSyncEnabled);
      if (isSyncEnabled) void performSync();
    }
  }
});


chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

  if (msg?.type === 'OPEN_OPTIONS') {
    chrome.runtime.openOptionsPage();
}

 
// ---------- Offscreen 보장 ----------
// const OFF_URL = chrome.runtime.getURL('offscreen.html');

// async function hasOffscreenDoc(): Promise<boolean> {
//   try {
//     if ('getContexts' in chrome.offscreen) {
//       // @ts-ignore
//       const ctx = await chrome.offscreen.getContexts();
//       return ctx.some((c: any) => c.documentUrl?.endsWith('/offscreen.html'));
//     }
//     // @ts-ignore
//     return (await chrome.offscreen.hasDocument?.()) ?? false;
//   } catch {
//     return false;
//   }
// }

// 단발 메시지(옵션 등에서 오는) 처리
chrome.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
  const m = msg as IncomingMsg;

  if (m?.type === 'OPEN_OPTIONS') {
    chrome.runtime.openOptionsPage();
  }

  // ===== OPTIONS → BG: 설정 커밋 요청 =====
  if (m?.topic === 'OFFSCREEN:SETTINGS_COMMIT') {
    const reqId = String(m.reqId ?? '');
    const event = m.event as string | undefined;
    const timeoutMs = (m.timeoutMs as number | undefined) ?? 7000;

    if (!ports.offscreen) {
      console.warn('[BG][SETTINGS] offscreen not ready');
      try {
        sendResponse({ ok: false, error: 'Offscreen not ready' });
      } catch {
        /* no-op */
      }
      return false; // sync 종료
    }

    // pending 등록
    const timer = setTimeout(() => {
      const ent = pending.get(reqId);
      if (!ent) return;
      pending.delete(reqId);
      console.warn('[BG][SETTINGS] timeout', reqId);
      ent.resolve({ ok: false, error: 'Timeout' });
    }, timeoutMs);

    pending.set(reqId, {
      resolve: (resp: unknown) => {
        clearTimeout(timer);
        try {
          sendResponse(resp);
        } catch (e) {
          console.warn('[BG] sendResponse failed:', e);
        }
      },
    });

    console.log('[BG][SETTINGS] → OFF', { reqId, event });
    ports.offscreen.postMessage(m);

    return true; // async 응답
  }

  return false;
});

// ✅ CORS 프리 이미지 fetch 프록시
  if (msg?.type === 'FETCH_IMAGE' && typeof msg.url === 'string') {
    (async () => {
      try {
        const resp = await fetch(msg.url, {
          credentials: 'omit',  // 쿠키/자격 미포함
          cache: 'no-store',
        });
        const mime = resp.headers.get('content-type') || '';
        const buf = await resp.arrayBuffer();
        sendResponse({ ok: true, mime, buf });
      } catch (e) {
        sendResponse({ ok: false, error: String(e) });
      }
    })();
    return true; // ← 비동기 응답을 위해 꼭 필요
  }
});;



// ===== 요청-응답 보류 관리 =====
type Pending = { resolve: (resp: unknown) => void };
const pending = new Map<string, Pending>();

// ---------- Offscreen 보장 ----------
const OFF_URL = chrome.runtime.getURL('src/offscreen/offscreen.html');

async function ensureOffscreen() {
  if (!('offscreen' in chrome)) {
    console.error(
      "[BG] offscreen unavailable. Need Chrome >=109 & 'offscreen' perm.",
    );
    return;
  }
  try {
    const has = await chrome.offscreen.hasDocument?.();
    if (has) return;
    console.log('[BG] creating offscreen:', OFF_URL);
    await chrome.offscreen.createDocument({
      url: OFF_URL,
      reasons: ['BLOBS'],
      justification: 'Maintain Socket.IO connection for real-time filtering',
    });
  } catch (e) {
    console.error('[BG] offscreen create failed:', e, chrome.runtime.lastError);
  }
}
chrome.runtime.onStartup?.addListener(ensureOffscreen);

const pendingToOffscreen: any[] = [];

// ---------- 포트 라우팅 ----------
chrome.runtime.onConnect.addListener((p) => {
  if (p.name === 'cv-content') {
    if (!ports.offscreen) ensureOffscreen();

    p.onMessage.addListener((msg) => {
      console.log('bgcheck', msg?.topic, msg?.data);
      console.log('[BG] from CONTENT:', msg?.topic, 'tab:', p.sender?.tab?.id);

      

      const wrapped = { ...msg, tabId: p.sender?.tab?.id ?? -1 };
      if (ports.offscreen) {
        ports.offscreen.postMessage(wrapped);
      } else {
        // 오프스크린 붙을 때까지 보관
        pendingToOffscreen.push(wrapped);
        console.log('[BG] queued→offscreen (no offscreen yet):', msg?.topic);
      }
    });

    p.onDisconnect.addListener(() => {
      const entry = [...ports.content.entries()].find(
        ([_, port]) => port === p,
      );
      if (entry) ports.content.delete(entry[0]);
    });

    if (p.sender?.tab?.id != null) ports.content.set(p.sender.tab.id, p);
  } else if (p.name === 'cv-offscreen') {
    ports.offscreen = p;

    p.onMessage.addListener((msg) => {
      console.log(
        '[BG] from OFFSCREEN:',
        msg?.topic,
        '→ tab:',
        msg.tabId ?? p.sender?.tab?.id,
      );

    })

      // 🔎 결과 프리뷰 로그 (오프스크린 → 콘텐츠)
      // if (isImageResults(msg)) {
      //   const results = msg?.data?.results ?? msg?.data?.targets ?? [];
      //   const count = results.length;
      //   const ids = previewIds(results, 'elementId');
      //   console.log('[BG] OFFSCREEN→CONTENT IMAGE_RESULTS', {
      //     count,
      //     idsPreview: ids,
      //   });

    p.onMessage.addListener((msg: unknown) => {
      const m = msg as IncomingMsg;

      // ===== Offscreen → BG: 설정 ACK/ERROR =====
      if (m?.topic === 'OFFSCREEN:SETTINGS_ACK' && m?.reqId != null) {
        const id = String(m.reqId);
        const ent = pending.get(id);
        if (ent) {
          pending.delete(id);
          console.log('[BG][SETTINGS] ACK from OFF:', id, m.data);
          ent.resolve({ ok: true, data: m.data });
        }
        return;
      }
      if (m?.topic === 'OFFSCREEN:SETTINGS_ERROR' && m?.reqId != null) {
        const id = String(m.reqId);
        const ent = pending.get(id);
        if (ent) {
          pending.delete(id);
          console.warn('[BG][SETTINGS] ERROR from OFF:', id, m.error, m.data);
          ent.resolve({ ok: false, error: m.error, data: m.data });
        }
        return;
      }

      // 일반 라우팅: offscreen → content (탭 타깃 우선)
      const tabId = (m.tabId ?? p.sender?.tab?.id) as number | undefined;
      if (tabId && ports.content.has(tabId)) {
        ports.content.get(tabId)!.postMessage(m);
      } else {
        ports.content.forEach((cp) => cp.postMessage(m));
      }
    });

    p.onDisconnect.addListener(() => {
      if (ports.offscreen === p) ports.offscreen = null;
    });
  }
});
