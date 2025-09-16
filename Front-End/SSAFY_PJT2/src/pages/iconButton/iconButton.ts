// const ROOT_ID = "cv-left-fab-root";
// const SHADOW_HOST_ID = "cv-left-fab-shadow-host";

// type Settings = {
//   showIcon?: boolean; // 기본 true
// };

// let inited = false;
// let removeGlobalHandlers: (() => void) | null = null;

// function createShadowHost() {
//   let host = document.getElementById(SHADOW_HOST_ID) as HTMLElement | null;
//   if (host) return host;

//   host = document.createElement("div");
//   host.id = SHADOW_HOST_ID;
//   Object.assign(host.style, {
//     position: "fixed",
//     left: "max(16px, env(safe-area-inset-left))",
//     bottom: "max(16px, env(safe-area-inset-bottom))",
//     zIndex: "2147483647",
//     transform: "none",
//     filter: "none",
//     // contain: "layout style paint",
//   } as CSSStyleDeclaration);

//   document.documentElement.appendChild(host);
//   return host;
// }

// function ensureRootInShadow() {
//   const host = createShadowHost();
//   const shadow = (host.shadowRoot ?? host.attachShadow({ mode: "open" }))!;
//   let root = shadow.getElementById(ROOT_ID);
//   if (!root) {
//     root = document.createElement("div");
//     root.id = ROOT_ID;
//     shadow.appendChild(root);
//   }
//   return { host, shadow, root };
// }

// function removeRoot() {
//   const host = document.getElementById(SHADOW_HOST_ID);
//   if (host?.parentElement) {
//     removeGlobalHandlers?.();
//     removeGlobalHandlers = null;
//     host.parentElement.removeChild(host);
//   }
//   inited = false;
// }

// function buildUI() {
//   const { root, shadow } = ensureRootInShadow();
//   root.innerHTML = ""; // reset

//   const style = document.createElement("style");
//   style.textContent = `
//   :host { all: initial; }
//   .btn { width:56px; height:56px; border-radius:50%; border:none; outline:none; cursor:pointer;
//          box-shadow:0 6px 18px rgba(0,0,0,0.2); background-size:cover; background-position:center; }
//   .menu { position: fixed; background:white; border-radius:12px;
//           box-shadow:0 8px 24px rgba(0,0,0,0.18); padding:8px; min-width:180px; display:none;
//           font-family: system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, sans-serif; }
//   .item { display:block; width:100%; text-align:left; background:transparent; border:none;
//           padding:10px 12px; border-radius:8px; cursor:pointer; font-size:14px; }
//   .item:hover, .item:focus { background:#f4f6f8; outline:none; }
//   .sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); border:0; }
// `;
//   shadow.appendChild(style);

//   // 버튼
//   const btn = document.createElement("button");
//   btn.className = "btn";
//   btn.setAttribute("aria-label", "CleanView 메뉴");
//   btn.setAttribute("aria-haspopup", "menu");
//   btn.setAttribute("aria-expanded", "false");
//   btn.setAttribute("title", "CleanView 메뉴");
//   btn.style.backgroundImage = `url(${chrome.runtime.getURL("src/assets/icons/logo.png")})`;
//   btn.style.pointerEvents = "auto";

//   // 메뉴
//   const menu = document.createElement("div");
//   menu.className = "menu";
//   menu.setAttribute("role", "menu");
//   menu.setAttribute("tabindex", "-1");
//   menu.style.pointerEvents = "auto";

//   const item = (label: string, onClick: () => void) => {
//     const a = document.createElement("button");
//     a.className = "item";
//     a.textContent = label;
//     a.setAttribute("role", "menuitem");
//     a.onclick = () => {
//       hideMenu();
//       onClick();
//     };
//     return a;
//   };

//   const goSettings = item("설정으로 가기", () => {
//     chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" });
//   });
//   const closeBtn = item("아이콘 닫기", async () => {
//     const { settings } = await chrome.storage.sync.get(["settings"]);
//     const s: Settings = { ...(settings as Settings), showIcon: false };
//     await chrome.storage.sync.set({ settings: s });
//   });

//   menu.appendChild(goSettings);
//   menu.appendChild(closeBtn);

//   // ▼ 버튼 '바로 위 중앙'에 메뉴를 위치시키는 함수 (무조건 위)
//   const GAP = 8;
//   const positionMenu = () => {
//     const r = btn.getBoundingClientRect();

//     const prevDisplay = menu.style.display;
//     const prevVis = menu.style.visibility;
//     menu.style.display = "block";
//     menu.style.visibility = "hidden";

//     const mw = menu.offsetWidth || 180;
//     const mh = menu.offsetHeight || 0;

//     let left = r.left + r.width / 2 - mw / 2;
//     left = Math.min(Math.max(8, left), window.innerWidth - mw - 8);

//     // 항상 '위'에 뜨게 강제(공간 부족하면 화면 상단 8px로 보정)
//     let top = Math.max(8, r.top - mh - GAP);

//     menu.style.left = `${left}px`;
//     menu.style.top = `${top}px`;

//     menu.style.visibility = prevVis || "visible";
//     menu.style.display = prevDisplay || "none";
//   };

//   const showMenu = () => {
//     positionMenu();
//     menu.style.display = "block";
//     btn.setAttribute("aria-expanded", "true");
//     (menu.querySelector(".item") as HTMLButtonElement | null)?.focus();
//   };
//   const hideMenu = () => {
//     menu.style.display = "none";
//     btn.setAttribute("aria-expanded", "false");
//   };

//   btn.addEventListener("click", (e) => {
//     e.stopPropagation();
//     const open = menu.style.display !== "none" && menu.style.display !== "";
//     open ? hideMenu() : showMenu();
//   });

//   // 바깥 클릭 시 닫기 (Shadow DOM 안전)
//   const onDocClick = (ev: MouseEvent) => {
//     const path = (ev.composedPath?.() ?? []) as EventTarget[];
//     const inside = path.includes(btn) || path.includes(menu) || path.includes((shadow as any).host);
//     if (!inside) hideMenu();
//   };
//   document.addEventListener("click", onDocClick, true);

//   // 열려 있을 때 스크롤/리사이즈 시 위치 재계산
//   const onRelayout = () => {
//     if (menu.style.display === "block") positionMenu();
//   };
//   window.addEventListener("resize", onRelayout);
//   window.addEventListener("scroll", onRelayout, true);

//   const onUnload = () => {
//     document.removeEventListener("click", onDocClick, true);
//     window.removeEventListener("resize", onRelayout);
//     window.removeEventListener("scroll", onRelayout, true);
//   };
//   window.addEventListener("beforeunload", onUnload);
//   removeGlobalHandlers = onUnload;

//   root.appendChild(btn);
//   root.appendChild(menu);
//   inited = true;
// }

// function applyVisibility(s?: Settings) {
//   const visible = s?.showIcon !== false; // 기본 보임
//   if (visible) {
//     if (!inited) buildUI();
//   } else {
//     removeRoot();
//   }
// }

// async function init() {
//   if (window.top !== window) return; // 탑 윈도우에서만

//   if (document.getElementById(SHADOW_HOST_ID)) {
//     inited = true;
//     return;
//   }

//   const { settings } = await chrome.storage.sync.get(["settings"]);
//   applyVisibility(settings as Settings | undefined);

//   chrome.storage.onChanged.addListener((changes, area) => {
//     if (area !== "sync") return;
//     if (changes.settings) {
//       const s = changes.settings.newValue as Settings | undefined;
//       applyVisibility(s);
//     }
//   });
// }

// if (document.readyState === "loading") {
//   document.addEventListener("DOMContentLoaded", init, { once: true });
// } else {
//   init();
// }


/** CleanView: FAB + Menu + Loading-Color (fetch/XHR/SPA/IMG) */

const ROOT_ID = "cv-left-fab-root";
const SHADOW_HOST_ID = "cv-left-fab-shadow-host";

type Settings = { showIcon?: boolean };

// ---- 튜플 타입 alias (TS 스프레드 에러 방지) ----
type FetchArgs = Parameters<typeof window.fetch>;
type PushArgs = Parameters<typeof history.pushState>;
type ReplaceArgs = Parameters<typeof history.replaceState>;
type XHROpenArgs = Parameters<typeof XMLHttpRequest.prototype.open>;
type XHRSendArgs = Parameters<typeof XMLHttpRequest.prototype.send>;

// ---- Window 확장 플래그(패치 중복 방지) ----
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
  const existing = document.getElementById(SHADOW_HOST_ID) as HTMLElement | null;
  if (existing) return existing;

  const host = document.createElement("div");
  host.id = SHADOW_HOST_ID;

  // 스타일(한 줄씩 지정: TS 경고 없음)
  host.style.position = "fixed";
  host.style.left = "max(16px, env(safe-area-inset-left))";
  host.style.bottom = "max(16px, env(safe-area-inset-bottom))";
  host.style.zIndex = "2147483647";
  host.style.transform = "none";
  host.style.filter = "none";

  (document.documentElement || document.body || document).appendChild(host);
  return host;
}

function ensureRootInShadow() {
  const host = createShadowHost();
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  let root = shadow.getElementById(ROOT_ID);
  if (!root) {
    root = document.createElement("div");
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
  root.innerHTML = "";

  const style = document.createElement("style");
  style.textContent = `
  :host { all: initial; }

  /* === 크기/색/보정 변수들 ===
     - --cv-btn-size        : 버튼(바깥 원) 크기
     - --cv-logo-size       : 로고(배경 이미지) 크기
     - --cv-fill-inset      : 로딩 오버레이(내부 원) inset (버튼-로고)/2
     - --cv-logo-offset-x/y : 로고 위치 미세 보정 (+x=오른쪽, +y=아래)
     - --cv-loading-color   : 내부 오버레이 컬러(지금은 사용 X, 필요시 켜면 됨)
     - --cv-ring-width      : 회전 링 두께
     - --cv-ring-track      : 링의 바탕 색(옅은 파랑)
     - --cv-ring-highlight  : 회전하는 하이라이트 색(진한 파랑)
  */
  :host {
    --cv-btn-size: 72px;
    --cv-logo-size: 56px;
    --cv-fill-inset: calc((var(--cv-btn-size) - var(--cv-logo-size)) / 2);
    --cv-logo-offset-x: 0px;
    --cv-logo-offset-y: 3px;

    --cv-loading-color: #3b82f6;

    --cv-ring-width: 4px;
    --cv-ring-track: rgba(59,130,246,.15);
    --cv-ring-highlight: rgba(59,130,246,.95);
  }

  .btn {
    position: relative;
    width: var(--cv-btn-size);
    height: var(--cv-btn-size);
    border-radius: 50%;
    border: none; outline: none; cursor: pointer;
    box-shadow: 0 6px 18px rgba(0,0,0,0.2);

    /* 로고 이미지는 고정 크기로 중앙 + 오프셋 보정 */
    background-repeat: no-repeat;
    background-size: var(--cv-logo-size) var(--cv-logo-size);
    background-position:
      calc(50% + var(--cv-logo-offset-x))
      calc(50% + var(--cv-logo-offset-y));
  }

  /* === 로딩 스피너(아우라 링) ===
     - ::before를 버튼보다 약간 크게 만들어 바깥쪽에 링을 그린 뒤,
       conic-gradient를 회전시켜 하이라이트가 도는 효과
     - mask로 내부를 뚫어서 "테두리"만 보이게 함
  */
  .btn::before {
    content: "";
    position: absolute;
    left: calc(-1 * var(--cv-ring-width));
    top: calc(-1 * var(--cv-ring-width));
    right: calc(-1 * var(--cv-ring-width));
    bottom: calc(-1 * var(--cv-ring-width));
    border-radius: 50%;
    pointer-events: none;
    opacity: 0;

    /* 회전할 색상 */
    background:
      conic-gradient(
        from 0deg,
        var(--cv-ring-highlight) 0deg 60deg,   /* 하이라이트 구간 길이 조절 */
        var(--cv-ring-track) 60deg 360deg     /* 나머지 트랙 */
      );

    /* 안쪽을 파서 링 두께만 보이게 */
    -webkit-mask:
      radial-gradient(
        farthest-side,
        #000 calc(100% - var(--cv-ring-width)),
        transparent calc(100% - var(--cv-ring-width))
      );
    mask:
      radial-gradient(
        farthest-side,
        #000 calc(100% - var(--cv-ring-width)),
        transparent calc(100% - var(--cv-ring-width))
      );

    transform: rotate(0deg);
  }

  .btn.loading::before {
    opacity: 1;
    animation: cv-rotate 1s linear infinite; /* 속도 조절 가능 */
  }

  @keyframes cv-rotate {
    to { transform: rotate(360deg); }
  }

  /* (옵션) 내부 색 오버레이 — 지금은 끔. 필요하면 아래 opacity를 0.9로 다시 바꿔 켜도 됨 */
  .btn .fill {
    position: absolute;
    left: var(--cv-fill-inset);
    right: var(--cv-fill-inset);
    top: var(--cv-fill-inset);
    bottom: var(--cv-fill-inset);
    border-radius: 50%;
    background: var(--cv-loading-color);
    opacity: 0; /* 기본 끔 */
    transition: opacity .18s ease;
    pointer-events: none;
  }
  .btn.loading .fill { opacity: 0; } /* 로딩시에도 유지해서 링만 보이게 */

  .menu {
    position: fixed;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.18);
    padding: 8px;
    min-width: 180px;
    display: none;
    font-family: system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, sans-serif;
  }

  .item {
    display: block; width: 100%; text-align: left;
    background: transparent; border: none;
    padding: 10px 12px; border-radius: 8px;
    cursor: pointer; font-size: 14px;
  }
  .item:hover, .item:focus { background: #f4f6f8; outline: none; }

  /* 동작 최소화 설정 사용자의 경우 애니메이션 비활성화 */
  @media (prefers-reduced-motion: reduce) {
    .btn.loading::before { animation: none; }
  }
`;


  shadow.appendChild(style);

  // 버튼
  const btn = document.createElement("button");
  btn.className = "btn";
  btn.setAttribute("aria-label", "CleanView 메뉴");
  btn.setAttribute("aria-haspopup", "menu");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("title", "CleanView 메뉴");
  btn.style.backgroundImage = `url(${chrome.runtime.getURL("src/assets/icons/logo.png")})`;
  btn.style.pointerEvents = "auto";

  // 내부 색상 오버레이
  const fill = document.createElement("span");
  fill.className = "fill";
  btn.appendChild(fill);

  // 메뉴
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("tabindex", "-1");
  menu.style.pointerEvents = "auto";

  const makeItem = (label: string, onClick: () => void) => {
    const a = document.createElement("button");
    a.className = "item";
    a.textContent = label;
    a.setAttribute("role", "menuitem");
    a.addEventListener("click", () => { hideMenu(); onClick(); });
    return a;
  };

  const goSettings = makeItem("설정으로 가기", () => {
    chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" });
  });
  const closeBtn = makeItem("아이콘 닫기", async () => {
    const { settings } = await chrome.storage.sync.get(["settings"]);
    const s: Settings = { ...(settings as Settings), showIcon: false };
    await chrome.storage.sync.set({ settings: s });
  });

  menu.appendChild(goSettings);
  menu.appendChild(closeBtn);

  // 버튼 '바로 위 중앙'
  const GAP = 8;
  const positionMenu = () => {
    const r = btn.getBoundingClientRect();

    const prevDisplay = menu.style.display;
    const prevVis = menu.style.visibility;
    menu.style.display = "block";
    (menu.style as any).visibility = "hidden";

    const mw = menu.offsetWidth || 180;
    const mh = menu.offsetHeight || 0;

    let left = r.left + r.width / 2 - mw / 2;
    left = Math.min(Math.max(8, left), window.innerWidth - mw - 8);

    let top = Math.max(8, r.top - mh - GAP); // 항상 위, 공간 없으면 8px까지
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;

    (menu.style as any).visibility = prevVis || "visible";
    menu.style.display = prevDisplay || "none";
  };

  const showMenu = () => {
    positionMenu();
    menu.style.display = "block";
    btn.setAttribute("aria-expanded", "true");
    (menu.querySelector(".item") as HTMLButtonElement | null)?.focus();
  };
  const hideMenu = () => {
    menu.style.display = "none";
    btn.setAttribute("aria-expanded", "false");
  };

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = menu.style.display !== "none" && menu.style.display !== "";
    open ? hideMenu() : showMenu();
  });

  // 바깥 클릭 닫기 (Shadow 안전)
  const onDocClick = (ev: MouseEvent) => {
    const path = (ev.composedPath?.() ?? []) as EventTarget[];
    const inside = path.includes(btn) || path.includes(menu) || path.includes((shadow as any).host);
    if (!inside) hideMenu();
  };
  document.addEventListener("click", onDocClick, true);

  // 열려 있을 때 스크롤/리사이즈 시 위치 재계산
  const onRelayout = () => { if (menu.style.display === "block") positionMenu(); };
  window.addEventListener("resize", onRelayout);
  window.addEventListener("scroll", onRelayout, true);

  const onUnload = () => {
    document.removeEventListener("click", onDocClick, true);
    window.removeEventListener("resize", onRelayout);
    window.removeEventListener("scroll", onRelayout, true);
  };
  window.addEventListener("beforeunload", onUnload);
  removeGlobalHandlers = onUnload;

  // ====== 로딩 감지: 초기 + SPA + 네트워크 + IMG ======
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  let isInitialLoading = document.readyState !== "complete";
  let isRouteLoading = false;
  let pending = 0; // fetch/XHR/IMG 등 전체 카운트
  let idleTimer: number | undefined;

  // IMG 추적 상태
  const imgState = new WeakMap<HTMLImageElement, { pending: boolean; key: string | null }>();

  const setLoadingVisual = (active: boolean) => {
    if (prefersReduced) {
      btn.classList.toggle("loading", false);
      return;
    }
    btn.classList.toggle("loading", active);
  };

  const scheduleIdleCheck = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      if (pending === 0) setLoadingVisual(isInitialLoading || isRouteLoading || pending > 0);
    }, 600); // 잔진동 방지
  };

  const applyLoading = () => {
    const active = isInitialLoading || isRouteLoading || pending > 0;
    setLoadingVisual(active);
  };

  // ---- 초기 문서 로딩 ----
  if (isInitialLoading) {
    applyLoading();
    const onReady = () => {
      if (document.readyState === "complete") {
        isInitialLoading = false;
        applyLoading();
        document.removeEventListener("readystatechange", onReady);
      }
    };
    document.addEventListener("readystatechange", onReady);
    window.addEventListener("load", () => { isInitialLoading = false; applyLoading(); }, { once: true });
  } else {
    applyLoading();
  }

  // ---- SPA 라우팅(History) ----
  const patchHistory = () => {
    if (window.__cv_hist_patched__) return;
    window.__cv_hist_patched__ = true;
    const fire = () => { isRouteLoading = true; applyLoading(); };
    const origPush = history.pushState.bind(history) as typeof history.pushState;
    const origReplace = history.replaceState.bind(history) as typeof history.replaceState;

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

    window.addEventListener("popstate", fire);
  };
  patchHistory();

  // 유튜브 네이티브 이벤트(있으면 사용)
  window.addEventListener("yt-navigate-start", () => { isRouteLoading = true; applyLoading(); }, true);
  window.addEventListener("yt-navigate-finish", () => { isRouteLoading = false; scheduleIdleCheck(); }, true);

  // ---- fetch 추적 ----
  if (!window.__cv_fetch_patched__) {
    window.__cv_fetch_patched__ = true;
    const origFetch = window.fetch.bind(window) as typeof window.fetch;
    (window as any).fetch = (...args: FetchArgs) => {
      pending++; applyLoading();
      return origFetch(...args).finally(() => { pending = Math.max(0, pending - 1); scheduleIdleCheck(); });
    };
  }

 // ---- XHR 추적 (오버로드 안전, VSCode 빨간줄 제거) ----
if (!window.__cv_xhr_patched__) {
  window.__cv_xhr_patched__ = true;

  const origOpen: typeof XMLHttpRequest.prototype.open = XMLHttpRequest.prototype.open;
  const origSend: typeof XMLHttpRequest.prototype.send = XMLHttpRequest.prototype.send;

  // open 오버로드 시그니처를 그대로 제공
  function openPatched(this: XMLHttpRequest, method: string, url: string | URL): void;
  function openPatched(
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    async: boolean,
    username?: string | null,
    password?: string | null
  ): void;
  function openPatched(this: XMLHttpRequest, ...args: any[]): void {
    // 여기서 pending 감소를 잡기 위해 loadend를 한 번만 걸어둠
    this.addEventListener("loadend", () => {
      pending = Math.max(0, pending - 1);
      scheduleIdleCheck();
    }, { once: false });

    // 원본 호출
    (origOpen as any).apply(this, args);
  }
  XMLHttpRequest.prototype.open = openPatched as typeof XMLHttpRequest.prototype.open;

  // send도 오버로드 시그니처 제공 (매개변수 없는 버전 / body 있는 버전)
  function sendPatched(this: XMLHttpRequest): void;
  function sendPatched(this: XMLHttpRequest, body: Document | BodyInit | null): void;
  function sendPatched(this: XMLHttpRequest, ...args: any[]): void {
    pending++; 
    applyLoading();
    (origSend as any).apply(this, args);
  }
  XMLHttpRequest.prototype.send = sendPatched as typeof XMLHttpRequest.prototype.send;
}


  // ---- IMG 로딩 추적 (초기 + 변화 감지) ----
  const computeImgKey = (img: HTMLImageElement) => {
    const srcset = img.getAttribute("srcset");
    const src = img.currentSrc || img.src || "";
    return srcset ? `srcset:${srcset}|src:${src}` : `src:${src}`;
  };

  const beginTrackImg = (img: HTMLImageElement) => {
    const key = computeImgKey(img);
    const state = imgState.get(img);
    // 이미 진행 중이면 무시
    if (state?.pending && state.key === key) return;

    if (!img.complete) {
      pending++; applyLoading();
      imgState.set(img, { pending: true, key });
      const onceDone = () => {
        const st = imgState.get(img);
        if (st && st.pending) {
          st.pending = false;
          imgState.set(img, st);
          pending = Math.max(0, pending - 1);
          scheduleIdleCheck();
        }
        img.removeEventListener("load", onceDone);
        img.removeEventListener("error", onceDone);
      };
      img.addEventListener("load", onceDone, { once: true });
      img.addEventListener("error", onceDone, { once: true });
    } else {
      // 이미 로드됨: 상태 갱신만
      imgState.set(img, { pending: false, key });
    }
  };

  // 초기 IMG 스캔
  Array.from(document.images).forEach((img) => beginTrackImg(img as HTMLImageElement));

  // IMG 추가/속성 변경 감지
  const mo = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList") {
        m.addedNodes.forEach((n) => {
          if (n instanceof HTMLImageElement) beginTrackImg(n);
          else if (n instanceof Element) n.querySelectorAll("img").forEach((img) => beginTrackImg(img as HTMLImageElement));
        });
      } else if (m.type === "attributes" && m.target instanceof HTMLImageElement) {
        // src/srcset 변경 시 새 로드로 판단
        beginTrackImg(m.target);
      }
    }
  });
  mo.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["src", "srcset"]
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

async function init() {
  if (window.top !== window) return; // 탑 윈도우만
  if (document.getElementById(SHADOW_HOST_ID)) { inited = true; return; }

  // 아이콘을 가장 먼저 띄움 (옵티미스틱)
  buildUI();

  // 설정 비동기 반영: 숨김이면 제거
  try {
    const { settings } = await chrome.storage.sync.get(["settings"]);
    if ((settings as Settings)?.showIcon === false) removeRoot();
  } catch { /* ignore */ }

  // 설정 변경 핫 반영
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes.settings) return;
    applyVisibility(changes.settings.newValue as Settings | undefined);
  });
}

// 문서 시작부터 바로 실행
init();
