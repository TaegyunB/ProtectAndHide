import type { ImageDecisionPayload, ImageBatchPayload, ImageItem } from "../types/realtime";
import { emitImageBatch } from "./ipc/emits";

const MAX_BYTES = 1_000_000;
const SUPPORTED = ["image/jpeg","image/jpg","image/png","image/webp","image/gif","image/bmp","image/tiff","image/x-icon","image/vnd.microsoft.icon"];
const genReqId = () => "req_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2,8);

//올바른 mime/filename
const mimeToExt: Record<string,string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/bmp": ".bmp",
  "image/tiff": ".tiff",
  "image/x-icon": ".ico",
  "image/vnd.microsoft.icon": ".ico",
};

function pickFilename(elementId: string, mime: string) {
  const ext = mimeToExt[mime] ?? "";
  return `${elementId}${ext}`;
}


let seq = 0;
const idMap = new WeakMap<HTMLImageElement, string>();
function ensureId(img: HTMLImageElement) {
  const existing = img.dataset.cvId || idMap.get(img);
  if (existing) { img.dataset.cvId = existing; return existing; }
  const id = `img_${++seq}`;
  idMap.set(img, id);
  img.dataset.cvId = id;
  return id;
}


async function blobFromImg(img: HTMLImageElement): Promise<Blob | null> {
  // 최우선: HTMLImageElement → canvas → Blob (cross-origin 안전한 곳만)
  try {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const blob: Blob = await new Promise(res => c.toBlob(b => res(b!), "image/jpeg", 0.92));
    return blob;
  } catch {
    // fallback: src를 fetch (동일 출처만 가능)
    try {
      const src = (img as HTMLImageElement).currentSrc || img.src;
      const r = await fetch(src);
      if (!r.ok) return null;
      return await r.blob();
    } catch { return null; }
  }
}




function inViewport(el: Element) {
  const r = el.getBoundingClientRect();
  const H = window.innerHeight || document.documentElement.clientHeight;
  const W = window.innerWidth || document.documentElement.clientWidth;
  return r.bottom > 0 && r.right > 0 && r.top < H && r.left < W;
}

const inflightKeyById = new Map<string, string>(); // elementId -> 진행중 key
const doneKeys = new Set<string>();                // 이미 완료된 key

function processKeyFor(img: HTMLImageElement): string {
  const id = ensureId(img);
  const src = (img.currentSrc || img.src || "");
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  // 같은 엘리먼트라도 src나 크기가 바뀌면 '새 버전'으로 인식
  return `${id}|${src}|${w}x${h}`;
}


function ensureStyle() {
  if (document.getElementById("cv-image-blur-style")) return;
  const style = document.createElement("style");
  style.id = "cv-image-blur-style";
  style.textContent = `
  img[data-cv-id].cv-blurred {
    filter: blur(16px) saturate(0.7) brightness(0.9) !important;
    transition: filter .2s ease;
  }

  /* 래퍼와 배지 */
  .cv-wrap {
    position: relative !important;
    display: inline-block !important;
    max-width: 100% !important;
    line-height: 0 !important;
  }
  .cv-wrap > img[data-cv-id] {
    display: block !important;        
    max-width: 100% !important;
    height: auto !important;
  }
  .cv-badge {
    position: absolute !important;
    left: 50% !important;
    top: 50% !important;
    transform: translate(-50%, -50%) !important;
    background: rgba(0,0,0,0.6) !important;
    color: #fff !important;
    padding: 0.25em 0.6em !important;
    border-radius: 999px !important;
    font-weight: 700 !important;
    white-space: nowrap !important;
    pointer-events: none !important;
    user-select: none !important;
    text-rendering: optimizeLegibility !important;
  }
  .cv-badge.hidden { display: none !important; }
`;
  document.documentElement.appendChild(style);
}





async function scanViewportAndSend() {
  const pageUrl = location.href;
  const imgs = Array.from(document.querySelectorAll("img")).filter(inViewport);
  if (!imgs.length) return;

  const items: ImageItem[] = [];
  for (const img of imgs) {
    const elementId = ensureId(img);

    const key = processKeyFor(img);

    if (doneKeys.has(key)) continue;

    if (inflightKeyById.get(elementId) === key) continue;


    const blob = await blobFromImg(img);
    if (!blob) continue;

    
    const mimeType = blob.type || "image/jpeg";
    if (!SUPPORTED.includes(mimeType)) continue;
    if (blob.size > MAX_BYTES) continue;

    inflightKeyById.set(elementId, key);
    
    // mkOverlay(img, elementId, "loading", "분석중입니다…");

    const ab = await blob.arrayBuffer();

    const u8 = new Uint8Array(ab.slice(0, 8));
    console.log("[CONTENT] BYTES", elementId, mimeType,
      pickFilename(elementId, mimeType), // 
      "len=", ab.byteLength,
      "head=", Array.from(u8).map(b=>b.toString(16).padStart(2,"0")).join(" ")
    );


    items.push({
      elementId,
      mimeType,
      filename: pickFilename(elementId, mimeType),
      size: blob.size,
      pageUrl,
      imageMetadata: {
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        alt: img.alt || null,
        src: (img as HTMLImageElement).currentSrc || (img as HTMLImageElement).src || null,
      },
      imageData: ab, 
    } as any);
  }

    const payload: ImageBatchPayload = {
    url: pageUrl,
    ts: Date.now(),
    images: items,
    reqId: genReqId(),
  };

  console.log("contentPage", payload)
  emitImageBatch(payload);
}



function observeLazyAndSendOnSettle() {
  const obs = new MutationObserver(muts => {
    // 의미 있는 변화만 필터 (img 추가/제거, img src/srcset 변경)
    const meaningful = muts.some(m => {
      if (m.type === "childList") {
        // 새로 생긴 img가 있는지?
        return [...m.addedNodes].some(n => (n as Element)?.tagName === "IMG");
      }
      if (m.type === "attributes") {
        const t = m.target as Element;
        if (t.tagName !== "IMG") return false;
        return m.attributeName === "src" || m.attributeName === "srcset";
      }
      return false;
    });
    if (meaningful) scheduleSend();
  });
  obs.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["src", "srcset"] // ✅ 꼭 넣어! (불필요 변경 무시)
  });
}



let sendTimer: number | null = null;
let lastSendAt = 0;
const SEND_DEBOUNCE_MS = 1200;   // 필요 시 1500~2000으로

function scheduleSend() {
  const now = Date.now();
  const rem = Math.max(0, SEND_DEBOUNCE_MS - (now - lastSendAt));
  if (sendTimer) clearTimeout(sendTimer);
  sendTimer = window.setTimeout(async () => {
    lastSendAt = Date.now();
    sendTimer = null;
    await scanViewportAndSend();
  }, rem);
}


//분석중입니다 표시

// ===== Overlay CSS & helpers =====
function ensureOverlayCSS() {
  if (document.getElementById("cv-overlay-style")) return;
  const s = document.createElement("style");
  s.id = "cv-overlay-style";
  s.textContent = `
  /* 이미지 블러(이미 있던 스타일) */
  img[data-cv-id].cv-blurred {
    filter: blur(16px) saturate(0.7) brightness(0.9) !important;
    transition: filter .2s ease;
    }

    /* 로딩 중 블러 */
    img[data-cv-id].cv-blurred-temp {
      filter: blur(12px) saturate(0.8) brightness(0.95) !important;
      transition: filter .2s ease;
    }
    
    /* 부모가 position:relative 아니면 overlay 못 얹으므로 살짝 강제 */
    [data-cv-wrap="1"] { position: relative !important; }
    
    .cv-overlay {
      position: absolute; inset: 0;
      display: flex; align-items: center; justify-content: center;
      pointer-events: none;
      }
      .cv-overlay[data-state="loading"] {
        background: rgba(0,0,0,0.25);
        backdrop-filter: blur(1px);
        }
        .cv-overlay[data-state="blurred"] {
          background: rgba(0,0,0,0.35);
          }
          .cv-overlay-inner {
            display: flex; gap: .5rem; align-items: center; justify-content: center;
            padding: .4rem .6rem; border-radius: .6rem;
            background: rgba(0,0,0,0.35);
            color: #fff;
            line-height: 1.2;
            font-weight: 600;
            text-shadow: 0 1px 2px rgba(0,0,0,.4);
            user-select: none;
            }
            .cv-spinner {
              width: 1em; height: 1em; border-radius: 50%;
              border: .18em solid rgba(255,255,255,0.35);
    border-top-color: #fff;
    animation: cvspin 1s linear infinite;
    }
    @keyframes cvspin { to { transform: rotate(360deg) } }
    .cv-text { white-space: nowrap; }
    `;
    document.documentElement.appendChild(s);
  }
  
  function parentWrapForOverlay(img: HTMLImageElement): HTMLElement {
    const parent = img.parentElement!;
    if (!parent) return document.body; // 극단적 fallback
    // 레이아웃 영향 적은 position:relative만 살짝 부여
    if (getComputedStyle(parent).position === "static") {
      parent.setAttribute("data-cv-wrap", "1");
      (parent as HTMLElement).style.position = "relative";
    } else {
      parent.setAttribute("data-cv-wrap", "1");
    }
    return parent as HTMLElement;
  }
  
  function calcFontSizeFor(img: HTMLImageElement) {
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    const base = Math.round(Math.max(w, h) * 0.06);   // 6%
    const size = Math.max(12, Math.min(base, 32));    // 12px ~ 32px
    const tooSmall = Math.min(w, h) < 80;             // 너무 작으면 텍스트 숨김
    return { size, tooSmall };
  }
  
  function mkOverlay(img: HTMLImageElement, elementId: string, state: "loading" | "blurred", text: string) {
    ensureOverlayCSS();
    const host = parentWrapForOverlay(img);
    const old = host.querySelector(`.cv-overlay[data-for="${CSS.escape(elementId)}"]`);
    if (old) old.remove();
    
    const ov = document.createElement("div");
    ov.className = "cv-overlay";
    ov.setAttribute("data-for", elementId);
    ov.setAttribute("data-state", state);
    
    const inner = document.createElement("div");
    inner.className = "cv-overlay-inner";
    
    const { size, tooSmall } = calcFontSizeFor(img);
    inner.style.fontSize = size + "px";
    
    if (state === "loading") {
      img.classList.add("cv-blurred-temp");
      const spin = document.createElement("div");
      spin.className = "cv-spinner";
      inner.appendChild(spin);
    }
    if (!tooSmall) {
      const label = document.createElement("span");
      label.className = "cv-text";
      label.textContent = text;
      inner.appendChild(label);
    }
    
    ov.appendChild(inner);
    host.appendChild(ov);
  }
  
  function removeOverlay(elementId: string) {
    const el = document.querySelector(`.cv-overlay[data-for="${CSS.escape(elementId)}"]`);
    el?.remove();

    const im = document.querySelector(`img[data-cv-id="${CSS.escape(elementId)}"]`) as HTMLImageElement | null;
    im?.classList.remove("cv-blurred-temp");
  }
  
  export function applyImageDecisions(payload: ImageDecisionPayload) {
    ensureStyle();
    ensureOverlayCSS();  
    
    for (const r of payload.results || []) {
      const img = document.querySelector(
        `img[data-cv-id="${CSS.escape(r.elementId)}"]`
      ) as HTMLImageElement | null;
          

      if (img) {
        const keyNow = processKeyFor(img);
        inflightKeyById.delete(r.elementId);
        doneKeys.add(keyNow);
      } else {
        inflightKeyById.delete(r.elementId);
      }


      // 1) 로딩 제거
      removeOverlay(r.elementId);
      
      // 2) 블러/해제
      if (img) {
      if (r.shouldBlur) {
        img.classList.add("cv-blurred");               // 영구 블러
        mkOverlay(img, r.elementId, "blurred", "가렸습니다");
      } else {
        img.classList.remove("cv-blurred");            // 원상복귀
      }
    }
    }
  }
  
  
  export function initImageBlur() {
    // ensureStyle();
    ensureOverlayCSS();
    scanViewportAndSend();        // 초기 스캔+전송
    observeLazyAndSendOnSettle(); // 지연/lazy 로드 정착 후 재전송
    
  }