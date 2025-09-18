/** CleanView: FAB + Menu + Loading-Color (fetch/XHR/SPA/IMG) */

const ROOT_ID = 'cv-left-fab-root';
const SHADOW_HOST_ID = 'cv-left-fab-shadow-host';

type Settings = { showIcon?: boolean };

type FetchArgs = Parameters<typeof window.fetch>;
type PushArgs = Parameters<typeof history.pushState>;
type ReplaceArgs = Parameters<typeof history.replaceState>;

declare global {
  interface Window {
    __cv_hist_patched__?: boolean;
    __cv_fetch_patched__?: boolean;
    __cv_xhr_patched__?: boolean;
  }
}

let inited = false;
let removeGlobalHandlers: (() => void) | null = null;

function createShadowHost() {
  const existing = document.getElementById(
    SHADOW_HOST_ID,
  ) as HTMLElement | null;
  if (existing) return existing;

  const host = document.createElement('div');
  host.id = SHADOW_HOST_ID;
  host.style.position = 'fixed';
  host.style.left = 'max(16px, env(safe-area-inset-left))';
  host.style.bottom = 'max(16px, env(safe-area-inset-bottom))';
  host.style.zIndex = '2147483647';
  host.style.transform = 'none';
  host.style.filter = 'none';

  (document.documentElement || document.body || document).appendChild(host);
  return host;
}

function ensureRootInShadow() {
  const host = createShadowHost();
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  let root = shadow.getElementById(ROOT_ID);
  if (!root) {
    root = document.createElement('div');
    root.id = ROOT_ID;
    shadow.appendChild(root);
  }
  return { host, shadow, root };
}

function removeRoot() {
  const host = document.getElementById(SHADOW_HOST_ID);
  if (host?.parentElement) {
    removeGlobalHandlers?.();
    removeGlobalHandlers = null;
    host.parentElement.removeChild(host);
  }
  inited = false;
}

function buildUI() {
  const { root, shadow } = ensureRootInShadow();
  root.innerHTML = '';

  const style = document.createElement('style');
  style.textContent = `
  :host { all: initial; }
  :host{
    --cv-btn-size: 72px;
    --cv-logo-size: 56px;
    --cv-logo-offset-x: 0px;   /* +면 오른쪽 */
    --cv-logo-offset-y: 3px;   /* +면 아래 */
    --cv-ring-width: 4px;
    --cv-ring-track: rgba(59,130,246,.15);
    --cv-ring-highlight: rgba(59,130,246,.95);
    --cv-rotate-speed: 1s;
    --cv-btn-bg: #ffffff;      /* 버튼 원 배경색 */
    --cv-btn-border: 1px solid rgba(0,0,0,.06);
  }

  .btn{
    position: relative;
    width: var(--cv-btn-size);
    height: var(--cv-btn-size);
    border-radius: 50%;
    border: var(--cv-btn-border);
    outline: none;
    cursor: pointer;
    box-shadow: 0 6px 18px rgba(0,0,0,0.2);
    background: var(--cv-btn-bg);
  }

  /* 로고: 별도 엘리먼트로, 회전 띠보다 앞(z=2) */
  .btn .logo{
    position: absolute;
    width: var(--cv-logo-size);
    height: var(--cv-logo-size);
    left: 50%; top: 50%;
    transform: translate(-50%, -50%) translate(var(--cv-logo-offset-x), var(--cv-logo-offset-y));
    background-repeat: no-repeat;
    background-size: contain;
    background-position: center;
    z-index: 2;
    pointer-events: none;
  }

  /* 회전 띠: 버튼 보더를 따라, 로고보다 뒤(z=1) */
  .btn::before{
    content:"";
    position:absolute;
    left:0; top:0; right:0; bottom:0;
    border-radius:50%;
    pointer-events:none;
    opacity:0;
    z-index:1;

    background:
      conic-gradient(
        from 0deg,
        var(--cv-ring-highlight) 0deg 60deg,
        var(--cv-ring-track)    60deg 360deg
      );

    /* 내부를 파서 '테두리만' 보이게 (콤마 꼭 필요!) */
    -webkit-mask:
      radial-gradient(
        farthest-side,
        transparent calc(100% - var(--cv-ring-width)),
        #000        calc(100% - var(--cv-ring-width))
      );
    mask:
      radial-gradient(
        farthest-side,
        transparent calc(100% - var(--cv-ring-width)),
        #000        calc(100% - var(--cv-ring-width))
      );

    transform: rotate(0deg);
  }
  .btn.loading::before{ opacity:1; animation: cv-rotate var(--cv-rotate-speed) linear infinite; }
  @keyframes cv-rotate{ to { transform: rotate(360deg); } }

  /* 필요시 켤 수 있는 내부 채움(지금은 끔) */
  .btn .fill{ position:absolute; inset:8px; border-radius:50%; background:#3b82f6; opacity:0; pointer-events:none; z-index:1; }
  .btn.loading .fill{ opacity:0; }

  .menu{
    position: fixed; background: #fff; border-radius: 12px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.18);
    padding: 8px; min-width: 180px; display: none;
    font-family: system-ui,-apple-system,Segoe UI,Roboto,Noto Sans,sans-serif;
  }
  .item{ display:block; width:100%; text-align:left; background:transparent; border:none; padding:10px 12px; border-radius:8px; cursor:pointer; font-size:14px; }
  .item:hover,.item:focus{ background:#f4f6f8; outline:none; }

  @media (prefers-reduced-motion: reduce){
    .btn.loading::before{ animation:none; }
  }
  `;
  shadow.appendChild(style);

  // 버튼
  const btn = document.createElement('button');
  btn.className = 'btn';
  btn.setAttribute('aria-label', 'CleanView 메뉴');
  btn.setAttribute('aria-haspopup', 'menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('title', 'CleanView 메뉴');
  btn.style.pointerEvents = 'auto';

  // 로고 (배경이미지로 넣던 것을 분리)
  const logo = document.createElement('span');
  logo.className = 'logo';
  logo.style.backgroundImage = `url(${chrome.runtime.getURL(
    'src/assets/icons/logo.png',
  )})`;
  btn.appendChild(logo);

  // 내부 색상 오버레이(옵션)
  const fill = document.createElement('span');
  fill.className = 'fill';
  btn.appendChild(fill);

  // 메뉴
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('tabindex', '-1');
  menu.style.pointerEvents = 'auto';

  const makeItem = (label: string, onClick: () => void) => {
    const a = document.createElement('button');
    a.className = 'item';
    a.textContent = label;
    a.setAttribute('role', 'menuitem');
    a.addEventListener('click', () => {
      hideMenu();
      onClick();
    });
    return a;
  };

  const goSettings = makeItem('설정으로 가기', () => {
    chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' });
  });
  const closeBtn = makeItem('아이콘 닫기', async () => {
    const { settings } = await chrome.storage.sync.get(['settings']);
    const s: Settings = { ...(settings as Settings), showIcon: false };
    await chrome.storage.sync.set({ settings: s });
  });

  menu.appendChild(goSettings);
  menu.appendChild(closeBtn);

  // 버튼 '바로 위 중앙'에 메뉴 위치
  const GAP = 8;
  const positionMenu = () => {
    const r = btn.getBoundingClientRect();
    const prevDisplay = menu.style.display;
    const prevVis = (menu.style as any).visibility;
    menu.style.display = 'block';
    (menu.style as any).visibility = 'hidden';

    const mw = menu.offsetWidth || 180;
    const mh = menu.offsetHeight || 0;

    let left = r.left + r.width / 2 - mw / 2;
    left = Math.min(Math.max(8, left), window.innerWidth - mw - 8);
    let top = Math.max(8, r.top - mh - GAP); // 항상 위

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    (menu.style as any).visibility = prevVis || 'visible';
    menu.style.display = prevDisplay || 'none';
  };

  const showMenu = () => {
    positionMenu();
    menu.style.display = 'block';
    btn.setAttribute('aria-expanded', 'true');
    (menu.querySelector('.item') as HTMLButtonElement | null)?.focus();
  };
  const hideMenu = () => {
    menu.style.display = 'none';
    btn.setAttribute('aria-expanded', 'false');
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = menu.style.display !== 'none' && menu.style.display !== '';
    open ? hideMenu() : showMenu();
  });

  // 바깥 클릭 닫기
  const onDocClick = (ev: MouseEvent) => {
    const path = (ev.composedPath?.() ?? []) as EventTarget[];
    const inside =
      path.includes(btn) ||
      path.includes(menu) ||
      path.includes((shadow as any).host);
    if (!inside) hideMenu();
  };
  document.addEventListener('click', onDocClick, true);

  // 열려 있을 때 스크롤/리사이즈 시 위치 재계산
  const onRelayout = () => {
    if (menu.style.display === 'block') positionMenu();
  };
  window.addEventListener('resize', onRelayout);
  window.addEventListener('scroll', onRelayout, true);

  const onUnload = () => {
    document.removeEventListener('click', onDocClick, true);
    window.removeEventListener('resize', onRelayout);
    window.removeEventListener('scroll', onRelayout, true);
  };
  window.addEventListener('beforeunload', onUnload);
  removeGlobalHandlers = onUnload;

  // ====== 로딩 감지 (초기 + SPA + fetch/XHR + IMG) ======
  const prefersReduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  let isInitialLoading = document.readyState !== 'complete';
  let isRouteLoading = false;
  let pending = 0;
  let idleTimer: number | undefined;

  const imgState = new WeakMap<
    HTMLImageElement,
    { pending: boolean; key: string | null }
  >();

  const setLoadingVisual = (active: boolean) => {
    if (prefersReduced) {
      btn.classList.toggle('loading', false);
      return;
    }
    btn.classList.toggle('loading', active);
  };
  const scheduleIdleCheck = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      if (pending === 0)
        setLoadingVisual(isInitialLoading || isRouteLoading || pending > 0);
    }, 600);
  };
  const applyLoading = () => {
    const active = isInitialLoading || isRouteLoading || pending > 0;
    setLoadingVisual(active);
  };

  if (isInitialLoading) {
    applyLoading();
    const onReady = () => {
      if (document.readyState === 'complete') {
        isInitialLoading = false;
        applyLoading();
        document.removeEventListener('readystatechange', onReady);
      }
    };
    document.addEventListener('readystatechange', onReady);
    window.addEventListener(
      'load',
      () => {
        isInitialLoading = false;
        applyLoading();
      },
      { once: true },
    );
  } else {
    applyLoading();
  }

  // SPA 라우팅
  const patchHistory = () => {
    if (window.__cv_hist_patched__) return;
    window.__cv_hist_patched__ = true;
    const fire = () => {
      isRouteLoading = true;
      applyLoading();
    };
    const origPush = history.pushState.bind(
      history,
    ) as typeof history.pushState;
    const origReplace = history.replaceState.bind(
      history,
    ) as typeof history.replaceState;
    history.pushState = function (...args: PushArgs) {
      const r = origPush(...args);
      fire();
      return r;
    } as typeof history.pushState;
    history.replaceState = function (...args: ReplaceArgs) {
      const r = origReplace(...args);
      fire();
      return r;
    } as typeof history.replaceState;
    window.addEventListener('popstate', fire);
  };
  patchHistory();

  // YouTube 네이티브 이벤트
  window.addEventListener(
    'yt-navigate-start',
    () => {
      isRouteLoading = true;
      applyLoading();
    },
    true,
  );
  window.addEventListener(
    'yt-navigate-finish',
    () => {
      isRouteLoading = false;
      scheduleIdleCheck();
    },
    true,
  );

  // fetch 추적
  if (!window.__cv_fetch_patched__) {
    window.__cv_fetch_patched__ = true;
    const origFetch = window.fetch.bind(window) as typeof window.fetch;
    (window as any).fetch = (...args: FetchArgs) => {
      pending++;
      applyLoading();
      return origFetch(...args).finally(() => {
        pending = Math.max(0, pending - 1);
        scheduleIdleCheck();
      });
    };
  }

  // XHR 추적
  if (!window.__cv_xhr_patched__) {
    window.__cv_xhr_patched__ = true;
    const origOpen: typeof XMLHttpRequest.prototype.open =
      XMLHttpRequest.prototype.open;
    const origSend: typeof XMLHttpRequest.prototype.send =
      XMLHttpRequest.prototype.send;

    function openPatched(
      this: XMLHttpRequest,
      method: string,
      url: string | URL,
    ): void;
    function openPatched(
      this: XMLHttpRequest,
      method: string,
      url: string | URL,
      async: boolean,
      username?: string | null,
      password?: string | null,
    ): void;
    function openPatched(this: XMLHttpRequest, ...args: any[]): void {
      this.addEventListener('loadend', () => {
        pending = Math.max(0, pending - 1);
        scheduleIdleCheck();
      });
      (origOpen as any).apply(this, args);
    }
    XMLHttpRequest.prototype.open =
      openPatched as typeof XMLHttpRequest.prototype.open;

    function sendPatched(this: XMLHttpRequest): void;
    function sendPatched(
      this: XMLHttpRequest,
      body: Document | BodyInit | null,
    ): void;
    function sendPatched(this: XMLHttpRequest, ...args: any[]): void {
      pending++;
      applyLoading();
      (origSend as any).apply(this, args);
    }
    XMLHttpRequest.prototype.send =
      sendPatched as typeof XMLHttpRequest.prototype.send;
  }

  // IMG 추적
  const computeImgKey = (img: HTMLImageElement) => {
    const srcset = img.getAttribute('srcset');
    const src = img.currentSrc || img.src || '';
    return srcset ? `srcset:${srcset}|src:${src}` : `src:${src}`;
  };
  const imgStateMap = imgState;
  const beginTrackImg = (img: HTMLImageElement) => {
    const key = computeImgKey(img);
    const state = imgStateMap.get(img);
    if (state?.pending && state.key === key) return;

    if (!img.complete) {
      pending++;
      applyLoading();
      imgStateMap.set(img, { pending: true, key });
      const onceDone = () => {
        const st = imgStateMap.get(img);
        if (st && st.pending) {
          st.pending = false;
          imgStateMap.set(img, st);
          pending = Math.max(0, pending - 1);
          scheduleIdleCheck();
        }
        img.removeEventListener('load', onceDone);
        img.removeEventListener('error', onceDone);
      };
      img.addEventListener('load', onceDone, { once: true });
      img.addEventListener('error', onceDone, { once: true });
    } else {
      imgStateMap.set(img, { pending: false, key });
    }
  };

  Array.from(document.images).forEach((img) =>
    beginTrackImg(img as HTMLImageElement),
  );
  const mo = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'childList') {
        m.addedNodes.forEach((n) => {
          if (n instanceof HTMLImageElement) beginTrackImg(n);
          else if (n instanceof Element)
            n.querySelectorAll('img').forEach((img) =>
              beginTrackImg(img as HTMLImageElement),
            );
        });
      } else if (
        m.type === 'attributes' &&
        m.target instanceof HTMLImageElement
      ) {
        beginTrackImg(m.target);
      }
    }
  });
  mo.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'srcset'],
  });

  // DOM 정리
  root.appendChild(btn);
  root.appendChild(menu);
  inited = true;
}

function applyVisibility(s?: Settings) {
  const visible = s?.showIcon !== false;
  if (visible) {
    if (!inited) buildUI();
  } else {
    removeRoot();
  }
}

async function _init() {
  if (window.top !== window) return;
  if (document.getElementById(SHADOW_HOST_ID)) {
    inited = true;
    return;
  }

  buildUI(); // 아이콘을 먼저 띄움
  try {
    const { settings } = await chrome.storage.sync.get(['settings']);
    if ((settings as Settings)?.showIcon === false) removeRoot();
  } catch {}

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes.settings) return;
    applyVisibility(changes.settings.newValue as Settings | undefined);
  });
}

/** 외부에서 호출하는 엔트리 */
export async function initIconMenu() {
  if (inited || document.getElementById(SHADOW_HOST_ID)) return;
  await _init();
}

/** (선택) 정리용: 아이콘/이벤트 해제 */
export function disposeIconMenu() {
  removeGlobalHandlers?.();
  removeGlobalHandlers = null;
  removeRoot();
}
