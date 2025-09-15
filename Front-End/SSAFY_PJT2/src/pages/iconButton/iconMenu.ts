const ROOT_ID = "cv-left-fab-root";
const SHADOW_HOST_ID = "cv-left-fab-shadow-host";

type Settings = {
  showIcon?: boolean; // 기본 true
};

let inited = false;
let removeGlobalHandlers: (() => void) | null = null;

function createShadowHost() {
  let host = document.getElementById(SHADOW_HOST_ID) as HTMLElement | null;
  if (host) return host;

  host = document.createElement("div");
  host.id = SHADOW_HOST_ID;
  Object.assign(host.style, {
    position: "fixed",
    left: "max(16px, env(safe-area-inset-left))",
    bottom: "max(16px, env(safe-area-inset-bottom))",
    zIndex: "2147483647",
    transform: "none",
    filter: "none",
    // contain: "layout style paint",
  } as CSSStyleDeclaration);

  document.documentElement.appendChild(host);
  return host;
}

function ensureRootInShadow() {
  const host = createShadowHost();
  const shadow = (host.shadowRoot ?? host.attachShadow({ mode: "open" }))!;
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
  root.innerHTML = ""; // reset

  const style = document.createElement("style");
  style.textContent = `
  :host { all: initial; }
  .btn { width:56px; height:56px; border-radius:50%; border:none; outline:none; cursor:pointer;
         box-shadow:0 6px 18px rgba(0,0,0,0.2); background-size:cover; background-position:center; }
  .menu { position: fixed; background:white; border-radius:12px;
          box-shadow:0 8px 24px rgba(0,0,0,0.18); padding:8px; min-width:180px; display:none;
          font-family: system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, sans-serif; }
  .item { display:block; width:100%; text-align:left; background:transparent; border:none;
          padding:10px 12px; border-radius:8px; cursor:pointer; font-size:14px; }
  .item:hover, .item:focus { background:#f4f6f8; outline:none; }
  .sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); border:0; }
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

  // 메뉴
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("tabindex", "-1");
  menu.style.pointerEvents = "auto";

  const item = (label: string, onClick: () => void) => {
    const a = document.createElement("button");
    a.className = "item";
    a.textContent = label;
    a.setAttribute("role", "menuitem");
    a.onclick = () => {
      hideMenu();
      onClick();
    };
    return a;
  };

  const goSettings = item("설정으로 가기", () => {
    chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" });
  });
  const closeBtn = item("아이콘 닫기", async () => {
    const { settings } = await chrome.storage.sync.get(["settings"]);
    const s: Settings = { ...(settings as Settings), showIcon: false };
    await chrome.storage.sync.set({ settings: s });
  });

  menu.appendChild(goSettings);
  menu.appendChild(closeBtn);

  // ▼ 버튼 '바로 위 중앙'에 메뉴를 위치시키는 함수 (무조건 위)
  const GAP = 8;
  const positionMenu = () => {
    const r = btn.getBoundingClientRect();

    const prevDisplay = menu.style.display;
    const prevVis = menu.style.visibility;
    menu.style.display = "block";
    menu.style.visibility = "hidden";

    const mw = menu.offsetWidth || 180;
    const mh = menu.offsetHeight || 0;

    let left = r.left + r.width / 2 - mw / 2;
    left = Math.min(Math.max(8, left), window.innerWidth - mw - 8);

    // 항상 '위'에 뜨게 강제(공간 부족하면 화면 상단 8px로 보정)
    let top = Math.max(8, r.top - mh - GAP);

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;

    menu.style.visibility = prevVis || "visible";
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

  // 바깥 클릭 시 닫기 (Shadow DOM 안전)
  const onDocClick = (ev: MouseEvent) => {
    const path = (ev.composedPath?.() ?? []) as EventTarget[];
    const inside = path.includes(btn) || path.includes(menu) || path.includes((shadow as any).host);
    if (!inside) hideMenu();
  };
  document.addEventListener("click", onDocClick, true);

  // 열려 있을 때 스크롤/리사이즈 시 위치 재계산
  const onRelayout = () => {
    if (menu.style.display === "block") positionMenu();
  };
  window.addEventListener("resize", onRelayout);
  window.addEventListener("scroll", onRelayout, true);

  const onUnload = () => {
    document.removeEventListener("click", onDocClick, true);
    window.removeEventListener("resize", onRelayout);
    window.removeEventListener("scroll", onRelayout, true);
  };
  window.addEventListener("beforeunload", onUnload);
  removeGlobalHandlers = onUnload;

  root.appendChild(btn);
  root.appendChild(menu);
  inited = true;
}

function applyVisibility(s?: Settings) {
  const visible = s?.showIcon !== false; // 기본 보임
  if (visible) {
    if (!inited) buildUI();
  } else {
    removeRoot();
  }
}

async function init() {
  if (window.top !== window) return; // 탑 윈도우에서만

  if (document.getElementById(SHADOW_HOST_ID)) {
    inited = true;
    return;
  }

  const { settings } = await chrome.storage.sync.get(["settings"]);
  applyVisibility(settings as Settings | undefined);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes.settings) {
      const s = changes.settings.newValue as Settings | undefined;
      applyVisibility(s);
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
