// // src/content/imageScan.ts
// import { emitImageBatch } from "./ipc/emits";
// import type { ImageBatchPayload, ImageItem } from "../types/realtime";

// const MAX_BYTES = 1_000_000;
// const SUPPORTED = ["image/jpeg","image/jpg","image/png","image/gif","image/webp","image/avif","image/bmp","image/tiff","image/x-icon","image/vnd.microsoft.icon"];

// const genReqId = () => "req_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2,8);

// async function blobFromImg(img: HTMLImageElement): Promise<Blob|null> {
//   try {
//     if (img.currentSrc || img.src) {
//       const r = await fetch(img.currentSrc || img.src).catch(() => null);
//       if (r && r.ok) return await r.blob();
//     }
//   } catch {}
//   // 캔버스 폴백
//   try {
//     const c = document.createElement("canvas");
//     const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
//     if (!w || !h) return null;
//     c.width = w; c.height = h;
//     const ctx = c.getContext("2d"); if (!ctx) return null;
//     ctx.drawImage(img, 0, 0, w, h);
//     return await new Promise<Blob>((res) => c.toBlob(b => res(b!), "image/jpeg", 0.9));
//   } catch { return null; }
// }

// function inViewport(el: Element) {
//   const r = el.getBoundingClientRect();
//   const H = window.innerHeight || document.documentElement.clientHeight;
//   const W = window.innerWidth || document.documentElement.clientWidth;
//   return r.bottom > 0 && r.right > 0 && r.top < H && r.left < W;
// }

// export async function scanAndSendViewportImages() {
//   const pageUrl = location.href;
//   const imgs = Array.from(document.querySelectorAll("img")).filter(inViewport);
//   if (!imgs.length) return;

//   const items: ImageItem[] = [];
//   let idx = 0;

//   for (const img of imgs) {
//     const elementId = img.dataset.cvId || `img_${++idx}`;
//     img.dataset.cvId = elementId;

//     let blob = await blobFromImg(img);
//     if (!blob) continue;

//     // 형식/크기 제한
//     if (!SUPPORTED.includes(blob.type)) continue;
//     if (blob.size > MAX_BYTES) continue;

//     const buf = await blob.arrayBuffer();
//     items.push({
//       elementId,
//       mimeType: blob.type,
//       size: blob.size,
//       pageUrl,
//       imageMetadata: {
//         width: img.naturalWidth || img.width,
//         height: img.naturalHeight || img.height,
//         alt: img.alt ?? null,
//         src: img.currentSrc || img.src || null,
//       },
//       binary: buf,
//     });
//   }

//   if (!items.length) return;

//   const payload: ImageBatchPayload = {
//     url: pageUrl,
//     ts: Date.now(),
//     reqId: genReqId(),
//     images: items,
//   };

//   // 한 번에!
  
//   emitImageBatch(payload);
// }

// src/content/imageScan.ts
import { emitImageBatch } from "./ipc/emits";
import type { ImageBatchPayload, ImageItem } from "../types/realtime";

const MAX_BYTES = 1_000_000;
const SUPPORTED = ["image/jpeg","image/jpg","image/png","image/gif","image/webp","image/avif","image/bmp","image/tiff","image/x-icon","image/vnd.microsoft.icon"];
const genReqId = () => "req_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2,8);

// ✅ 페이지 수명 동안 안정적 ID 보장 (중복/undefined 방지)
let seq = 0;
const idMap = new WeakMap<HTMLImageElement, string>();
function ensureId(img: HTMLImageElement) {
  const existing = img.dataset.cvId || idMap.get(img);
  if (existing) { img.dataset.cvId = existing; return existing; }
  const id = `img_${++seq}`;
  img.dataset.cvId = id;
  idMap.set(img, id);
  return id;
}

async function blobFromImg(img: HTMLImageElement): Promise<Blob|null> {
  try {
    if (img.currentSrc || img.src) {
      const r = await fetch(img.currentSrc || img.src).catch(() => null);
      if (r && r.ok) return await r.blob();
    }
  } catch {}
  // 캔버스 폴백
  try {
    const c = document.createElement("canvas");
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    c.width = w; c.height = h;
    const ctx = c.getContext("2d"); if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob | null>((res) => c.toBlob(b => res(b || null), "image/jpeg", 0.9));
  } catch { return null; }
}

function inViewport(el: Element) {
  const r = el.getBoundingClientRect();
  const H = window.innerHeight || document.documentElement.clientHeight;
  const W = window.innerWidth || document.documentElement.clientWidth;
  return r.bottom > 0 && r.right > 0 && r.top < H && r.left < W;
}

export async function scanAndSendViewportImages() {
  const pageUrl = location.href;
  const imgs = Array.from(document.querySelectorAll("img")).filter(inViewport);
  if (!imgs.length) return;

  const items: ImageItem[] = [];

  for (const img of imgs) {
    const elementId = ensureId(img);

    let blob = await blobFromImg(img);
    if (!blob) continue;

    // 형식/크기 제한 (캔버스 폴백이면 type이 빈 문자열일 수 있음 → jpeg로 간주)
    const mime = blob.type || "image/jpeg";
    if (!SUPPORTED.includes(mime)) continue;
    if (blob.size > MAX_BYTES) continue;

    const buf = await blob.arrayBuffer();
    items.push({
      elementId,
      mimeType: mime,
      size: blob.size,
      pageUrl,
      imageMetadata: {
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        alt: img.alt ?? null,
        src: img.currentSrc || img.src || null,
      },
      binary: buf,
    });
  }

  if (!items.length) return;

  const payload: ImageBatchPayload = {
    url: pageUrl,
    ts: Date.now(),
    reqId: genReqId(),
    images: items,
  };

  // ✅ 여기서 'batch'가 아니라 'payload'로 찍어야 함
  const idsPreview = payload.images.map(i => i.elementId).slice(0, 10);
  const approxBytes = payload.images.reduce(
    (n, it) => n + (it.binary instanceof ArrayBuffer ? it.binary.byteLength : (it.binary as any)?.length ?? 0),
    0
  );

  console.log("[CONTENT] → IMAGE_BATCH", {
    url: payload.url,
    count: payload.images.length,
    idsPreview,
    approxBytes
  });

  ;(window as any).lastPayload = payload;
  try {
    emitImageBatch(payload);
  } catch (e) {
    console.error("[CONTENT] emitImageBatch failed:", e);
  }
}
