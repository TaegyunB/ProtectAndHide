// 설정 상태 관리
let isIconEnabled = true;
let isSyncEnabled = true;

// 아이콘 표시/숨김 함수 (플로팅 버튼만 제어, 팝업은 항상 활성화)
const updateIconVisibility = () => {
  // chrome.action은 항상 활성화 상태 유지 (팝업 접근 가능)
  chrome.action.enable();

  if (isIconEnabled) {
    console.log('[BG] 플로팅 아이콘 버튼 활성화');
  } else {
    console.log('[BG] 플로팅 아이콘 버튼 비활성화');
  }
};

// 동기화 기능
const performSync = async () => {
  try {
    console.log('[BG] 동기화 시작');
    // Chrome storage sync를 통한 자동 동기화
    const result = await chrome.storage.sync.get(null);
    console.log('[BG] 동기화된 데이터:', result);

    // 추가 동기화 로직 (필요시)
    // 예: 서버와의 동기화, 다른 데이터 처리 등

    console.log('[BG] 동기화 완료');
  } catch (error) {
    console.error('[BG] 동기화 실패:', error);
  }
};

// 설정 로드 및 상태 업데이트
const loadSettingsAndUpdate = async () => {
  try {
    const result = await chrome.storage.sync.get(['settings']);
    const settings = result.settings || {};

    isIconEnabled = settings.showIcon !== false;
    isSyncEnabled = settings.syncEnabled !== false;

    updateIconVisibility();

    if (isSyncEnabled) {
      performSync();
    }
  } catch (error) {
    console.error('[BG] 설정 로드 실패:', error);
    // 에러 시 기본값으로 설정
    isIconEnabled = true;
    isSyncEnabled = true;
    updateIconVisibility();
  }
};

// 확장 프로그램 설치 시
chrome.runtime.onInstalled.addListener(() => {
  console.log('[BG] Extension installed');
  loadSettingsAndUpdate();
});

// 설정 변경 감지
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes.settings) {
    const newSettings = changes.settings.newValue || {};
    const oldSettings = changes.settings.oldValue || {};

    // showIcon 설정이 변경된 경우
    if (newSettings.showIcon !== oldSettings.showIcon) {
      isIconEnabled = newSettings.showIcon !== false;
      updateIconVisibility();
      console.log('[BG] 아이콘 설정 변경:', isIconEnabled);
    }

    // syncEnabled 설정이 변경된 경우
    if (newSettings.syncEnabled !== oldSettings.syncEnabled) {
      isSyncEnabled = newSettings.syncEnabled !== false;
      console.log('[BG] 동기화 설정 변경:', isSyncEnabled);
      if (isSyncEnabled) {
        performSync();
      }
    }
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'OPEN_OPTIONS') {
    console.log('[bg] OPEN_OPTIONS');
    chrome.runtime.openOptionsPage();
  }
});



// ---- CV metrics sink ----
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "CV_METRIC") {
    const metric = msg.payload;
    // append into storage.local 'cv_metrics'
    chrome.storage.local.get({ cv_metrics: [] }, (res) => {
      const arr = Array.isArray(res.cv_metrics) ? res.cv_metrics : [];
      arr.push(metric);
      chrome.storage.local.set({ cv_metrics: arr }, () => {
        // eslint-disable-next-line no-console
        console.log("[BG] CV_METRIC stored:", metric.url, metric.elapsedFromNavMs, "ms");
        sendResponse({ ok: true });
      });
    });
    return true; // async
  }
});
