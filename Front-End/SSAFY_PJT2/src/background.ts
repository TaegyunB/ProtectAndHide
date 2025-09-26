// src/background.ts

let isIconEnabled = true;
let isSyncEnabled = true;

import { IPC_TOPICS } from './content/ipc/events';

//테스트용, 종료시 false로 바꾸기
const DEV_MOCK = false;
 

// === Debug helpers (추가) ===
const previewIds = (arr?: any[], key = 'elementId', n = 10) =>
  Array.isArray(arr) ? arr.slice(0, n).map((x) => x?.[key]) : [];
const isImageResults = (m: any) =>
  m?.topic === 'OFFSCREEN:IMAGE_RESULTS' || m?.topic === 'IMAGE_RESULTS';

type PortMap = {
  content: Map<number, chrome.runtime.Port>;
  offscreen: chrome.runtime.Port | null;
};
const ports: PortMap = { content: new Map(), offscreen: null };

const updateIconVisibility = () => {
  chrome.action.enable();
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
    const settings = result.settings || {};
    isIconEnabled = settings.showIcon !== false;
    isSyncEnabled = settings.syncEnabled !== false;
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
    const n = changes.settings.newValue || {};
    const o = changes.settings.oldValue || {};
    if (n.showIcon !== o.showIcon) {
      isIconEnabled = n.showIcon !== false;
      updateIconVisibility();
      console.log('[BG] 아이콘 설정 변경:', isIconEnabled);
    }
    if (n.syncEnabled !== o.syncEnabled) {
      isSyncEnabled = n.syncEnabled !== false;
      console.log('[BG] 동기화 설정 변경:', isSyncEnabled);
      if (isSyncEnabled) performSync();
    }
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'OPEN_OPTIONS') chrome.runtime.openOptionsPage();
});

// ---------- Offscreen 보장 ----------
const OFF_URL = chrome.runtime.getURL('offscreen/offscreen.html');

async function hasOffscreenDoc(): Promise<boolean> {
  try {
    if ('getContexts' in chrome.offscreen) {
      // @ts-ignore
      const ctx = await chrome.offscreen.getContexts();
      return ctx.some((c: any) => c.documentUrl?.endsWith('/offscreen.html'));
    }
    // @ts-ignore
    return (await chrome.offscreen.hasDocument?.()) ?? false;
  } catch {
    return false;
  }
}

async function ensureOffscreen() {
  if (!('offscreen' in chrome)) {
    console.error(
      "[BG] offscreen unavailable. Need Chrome >=109 & 'offscreen' perm.",
    );
    return;
  }
  try {
    // @ts-ignore
    const has = await hasOffscreenDoc();
    if (has) return;
    console.log('[BG] creating offscreen:', OFF_URL);
    await chrome.offscreen.createDocument({
      url: OFF_URL, // 🔧 경로 통일
      reasons: [chrome.offscreen.Reason.WORKERS],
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

      // MOCK 가로채기: content → BG 시점 (3초 지연 후 전체 결과 반환)
      if (DEV_MOCK && msg?.topic === IPC_TOPICS.IMAGE_BATCH) {
        const batch = msg.data as import('./types/realtime').ImageBatchPayload;
        const images = batch?.images ?? [];
        const tabId = p.sender?.tab?.id as number | undefined;

        if (!images.length) return; // 보낼 게 없으면 패스

        // 어떤 이미지를 가릴지 선택: 21번째가 있으면 그거, 없으면 첫 번째
        const blurIndex = images.length > 20 ? 20 : 0;

        const MOCK_DELAY_MS = 3000; // ⏱️ “분석중입니다” 보여줄 시간

        setTimeout(() => {
          // 전체 이미지에 대한 결과를 만들어서 보내야 로딩 오버레이가 다 사라짐!
          const results = images.map((it, idx) => ({
            elementId: it.elementId,
            shouldBlur: idx === blurIndex, // 선택한 것만 true
            confidence: idx === blurIndex ? 0.92 : 0.01,
            ...(idx === blurIndex ? { primaryCategory: 'HO' as const } : {}),
            // ↑ 타입이 배열이라면: ...(idx===blurIndex ? { primaryCategory: ["HORROR"] as const } : {})
          }));

          const mock: import('./types/realtime').ImageDecisionPayload = {
            processingTime: MOCK_DELAY_MS,
            processedAt: new Date().toISOString(),
            results,
          };

          const envelope: import('./types/realtime').IpcEnvelope<
            typeof IPC_TOPICS.IMAGE_RESULTS,
            typeof mock
          > = {
            topic: IPC_TOPICS.IMAGE_RESULTS,
            data: mock,
            tabId,
          };

          if (tabId && ports.content.has(tabId)) {
            ports.content.get(tabId)!.postMessage(envelope);
          } else {
            ports.content.forEach((cp) => cp.postMessage(envelope));
          }

          console.log('[BG][MOCK]', {
            delayedMs: MOCK_DELAY_MS,
            blurred: results.find((r) => r.shouldBlur)?.elementId,
            total: results.length,
          });
        }, MOCK_DELAY_MS);

        return; // 🚫 오프스크린/실서버로 포워딩하지 않음
      }
      //// mock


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

      // 🔎 결과 프리뷰 로그 (오프스크린 → 콘텐츠)
      if (isImageResults(msg)) {
        const results = msg?.data?.results ?? msg?.data?.targets ?? [];
        const count = results.length;
        const ids = previewIds(results, 'elementId');
        console.log('[BG] OFFSCREEN→CONTENT IMAGE_RESULTS', {
          count,
          idsPreview: ids,
        });
      }

      // 일반 라우팅: offscreen → content (탭 타깃 우선)
      const tabId = (msg.tabId ?? p.sender?.tab?.id) as number | undefined;
      if (tabId && ports.content.has(tabId)) {
        ports.content.get(tabId)!.postMessage(msg);
      } else {
        ports.content.forEach((cp) => cp.postMessage(msg)); // 브로드캐스트
      }
    });

    p.onDisconnect.addListener(() => {
      if (ports.offscreen === p) ports.offscreen = null;
    });
  }
});
