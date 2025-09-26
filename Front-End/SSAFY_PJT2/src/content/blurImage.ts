import type {
  ImageDecisionPayload,
  ImageBatchPayload,
  ImageItem,
} from '../types/realtime';
import { emitImageBatch } from './ipc/emits';

const MAX_BYTES = 2_000_000;
const SUPPORTED = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/avif',
];
const genReqId = () =>
  'req_' +
  Date.now().toString(36) +
  '_' +
  Math.random().toString(36).slice(2, 8);

//올바른 mime/filename
const mimeToExt: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/bmp': '.bmp',
  'image/tiff': '.tiff',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
  'image/avif': '.avif',
};

const BACKEND_OK = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

async function forceToJpeg(blob: Blob, quality = 0.92): Promise<Blob> {
  // 원래부터 백엔드 허용 타입이면 그대로(선택: 그래도 JPEG 강제하고 싶으면 이 if 지워)
  if (BACKEND_OK.has(blob.type)) return blob;

  // Blob -> ImageBitmap -> (Offscreen)Canvas -> JPEG Blob
  const bmp = await createImageBitmap(blob);
  try {
    if ('OffscreenCanvas' in window) {
      const c = new OffscreenCanvas(bmp.width || 1, bmp.height || 1);
      const g = c.getContext('2d')!;
      g.drawImage(bmp, 0, 0);
      return await c.convertToBlob({ type: 'image/jpeg', quality });
    } else {
      const c = document.createElement('canvas');
      c.width = bmp.width || 1;
      c.height = bmp.height || 1;
      const g = c.getContext('2d')!;
      g.drawImage(bmp, 0, 0);
      return await new Promise<Blob>((res, rej) =>
        c.toBlob(
          (b) => (b ? res(b) : rej(new Error('toBlob failed'))),
          'image/jpeg',
          quality,
        ),
      );
    }
  } finally {
    bmp.close?.();
  }
}

function pickFilename(elementId: string, mime: string) {
  const ext = mimeToExt[mime] ?? '';
  return `${elementId}${ext}`;
}

let seq = 0;
const idMap = new WeakMap<HTMLImageElement, string>();
function ensureId(img: HTMLImageElement) {
  const existing = img.dataset.cvId || idMap.get(img);
  if (existing) {
    img.dataset.cvId = existing;
    return existing;
  }
  const id = `img_${++seq}`;
  idMap.set(img, id);
  img.dataset.cvId = id;
  return id;
}

async function blobFromImg(img: HTMLImageElement): Promise<Blob | null> {
  // 최우선: HTMLImageElement → canvas → Blob (cross-origin 안전한 곳만)
  try {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);

    return await new Promise((res) =>
      c.toBlob((b) => res(b!), 'image/jpeg', 0.92),
    );
  } catch {
    // fallback: src를 fetch (동일 출처만 가능)
    try {
      const src = (img as HTMLImageElement).currentSrc || img.src;
      const r = await fetch(src, {
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (!r.ok) return null;
      const blob = await r.blob();

      const type =
        blob.type ||
        (/\.avif(\?|$)/i.test(src)
          ? 'image/avif'
          : /\.webp(\?|$)/i.test(src)
          ? 'image/webp'
          : /\.png(\?|$)/i.test(src)
          ? 'image/png'
          : 'image/jpeg');

      return type === blob.type
        ? blob
        : new Blob([await blob.arrayBuffer()], { type });
    } catch {
      return null;
    }
  }
}

function inViewport(el: Element) {
  const r = el.getBoundingClientRect();
  const H = window.innerHeight || document.documentElement.clientHeight;
  const W = window.innerWidth || document.documentElement.clientWidth;
  return r.bottom > 0 && r.right > 0 && r.top < H && r.left < W;
}

const inflightKeyById = new Map<string, string>(); // elementId -> 진행중 key
const doneKeys = new Set<string>(); // 이미 완료된 key

function processKeyFor(img: HTMLImageElement): string {
  const id = ensureId(img);
  const src = img.currentSrc || img.src || '';
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  // 같은 엘리먼트라도 src나 크기가 바뀌면 '새 버전'으로 인식
  return `${id}|${src}|${w}x${h}`;
}

// 영어 primaryCategory → 한글 라벨 매핑
const CATEGORY_KO: Record<string, string> = {
  CRIME: '범죄',
  ACCIDENT: '참사',
  HORROR: '공포',
  GORE: '고어',
};

function mapCategoryToKo(cat: unknown): string {
  // 배열이면 첫 값, 문자열 아니면 기본값
  let s = Array.isArray(cat) ? cat[0] : cat;
  if (typeof s !== 'string') return '성인';

  const trimmed = s.trim();
  // 이미 한글로 오면 그대로 표시
  if (/[가-힣]/.test(trimmed)) return trimmed;

  // 공백 제거 + 대문자 키
  const key = trimmed.replace(/\s+/g, '').toUpperCase();
  return CATEGORY_KO[key] ?? '성인';
}

function ensureStyle() {
  if (document.getElementById('cv-image-blur-style')) return;
  const style = document.createElement('style');
  style.id = 'cv-image-blur-style';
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
  const imgs = Array.from(document.querySelectorAll('img')).filter(inViewport);
  if (!imgs.length) return;

  const items: ImageItem[] = [];
  for (const img of imgs) {
    const elementId = ensureId(img);
    const key = processKeyFor(img);
    if (doneKeys.has(key)) continue;

    if (inflightKeyById.get(elementId) === key) continue;

    const blob = await blobFromImg(img);
    if (!blob) continue;

    //// 1) 백엔드 허용 타입이면 그대로, 아니면 JPEG으로 변환
    const isOk = BACKEND_OK.has(blob.type);
    const sendBlob = isOk ? blob : await forceToJpeg(blob);

    // 2) 라벨은 "실제 바이트"에 맞춰!
    const mimeType = isOk ? blob.type || 'image/jpeg' : 'image/jpeg'; // 라벨도 JPEG로
    const filename = pickFilename(elementId, mimeType);

    if (!SUPPORTED.includes(mimeType)) {
      console.warn('[CONTENT] skip: unsupported mime', elementId, mimeType);
      continue;
    }

    if (sendBlob.size > MAX_BYTES) {
      console.warn('[CONTENT] skip: too big', elementId, blob.size);
      continue;
    }

    inflightKeyById.set(elementId, key);

    mkOverlay(img, elementId, 'loading', '분석중…');

    const ab = await sendBlob.arrayBuffer();

    //JPEG 시그니처 확인
    // const sig = (h: number[]) =>
    //   h.map((b) => b.toString(16).padStart(2, '0')).join(' ');
    // const head = Array.from(new Uint8Array(ab.slice(0, 4)));
    // if (!(head[0] === 0xff && head[1] === 0xd8)) {
    //   console.warn('[CONTENT] not-a-jpeg-head', elementId, sig(head));
    //   // JPEG이면 보통 ff d8 ff e0 / ff d8 ff e1 이런 식으로 찍혀야 함
    // }

    if (mimeType.startsWith('image/jpeg')) {
      const head = new Uint8Array(ab.slice(0, 4));
      const hex = [...head]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join(' ');
      if (!(head[0] === 0xff && head[1] === 0xd8)) {
        console.warn('[CONTENT] not-a-jpeg-head', elementId, hex);
      }
    }

    const u8 = new Uint8Array(ab.slice(0, 8));
    console.log(
      '[CONTENT] BYTES',
      elementId,
      mimeType,
      filename,
      'len=',
      ab.byteLength,
      'head=',
      Array.from(u8)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join(' '),
    );

    items.push({
      elementId,
      mimeType,
      filename,
      size: sendBlob.size,
      pageUrl,
      imageMetadata: {
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        alt: img.alt || null,
        src:
          (img as HTMLImageElement).currentSrc ||
          (img as HTMLImageElement).src ||
          null,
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

  console.log('contentPage', payload);
  emitImageBatch(payload);
}

function observeLazyAndSendOnSettle() {
  const obs = new MutationObserver((muts) => {
    let meaningful = false;

    for (const m of muts) {
      if (m.type === 'childList') {
        for (const n of m.addedNodes) {
          const el = n as Element;
          if (el?.tagName === 'IMG') {
            markPending(el as HTMLImageElement);
            meaningful = true;
          }

          // 자식 아래에 IMG가 우루루 생기는 케이스 커버
          el?.querySelectorAll?.('img')?.forEach((img) => {
            markPending(img as HTMLImageElement); // ✅ 중첩 추가 즉시
            meaningful = true;
          });
        }
      }
      if (m.type === 'attributes') {
        const t = m.target as Element;
        if (
          t.tagName === 'IMG' &&
          (m.attributeName === 'src' || m.attributeName === 'srcset')
        ) {
          markPending(t as HTMLImageElement); // ✅ src 변하면 즉시 "분석중"
          meaningful = true;
        }
      }
    }

    if (meaningful) scheduleSend(); // 전송은 디바운스
  });

  obs.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['src', 'srcset'],
  });
}

let sendTimer: number | null = null;
let lastSendAt = 0;
const SEND_DEBOUNCE_MS = 1200; // 필요 시 1500~2000으로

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
  if (document.getElementById('cv-overlay-style')) return;
  const s = document.createElement('style');
  s.id = 'cv-overlay-style';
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
  display: flex;
  gap: .5rem;
  align-items: center;
  justify-content: center;
  padding-block: .7em;
  padding-inline: 1em;
  background: rgba(0,0,0,0.35);
  color: #fff;
  line-height: 1.2;
  font-weight: 600;
  text-shadow: 0 1px 2px rgba(0,0,0,.4);
  user-select: none;
  max-width: 100%;
  box-sizing: border-box;
  border-radius: 12px;
  }
  .cv-spinner {
    width: 1em;
    height: 1em;
    border-radius: 50%;
    border: .18em solid rgba(255,255,255,0.35);
    border-top-color: #fff;
    animation: cvspin 1s linear infinite;
    }
    @keyframes cvspin { to { transform: rotate(360deg) } }
    .cv-text { 
      display: flex;
      flex-direction: column;
      align-items: center;   
      text-align: center;     
      white-space: pre-line;
      word-break: break-word;  
    }
    .cv-text small {
    font-size: 0.8em;      
    margin-top: 0.2em;      
    opacity: 0.85;          
    }
    `;
  document.documentElement.appendChild(s);
}

function parentWrapForOverlay(img: HTMLImageElement): HTMLElement {
  const parent = img.parentElement!;
  if (!parent) return document.body; // 극단적 fallback
  // 레이아웃 영향 적은 position:relative만 살짝 부여
  if (getComputedStyle(parent).position === 'static') {
    parent.setAttribute('data-cv-wrap', '1');
    (parent as HTMLElement).style.position = 'relative';
  } else {
    parent.setAttribute('data-cv-wrap', '1');
  }
  return parent as HTMLElement;
}

function calcFontSizeFor(img: HTMLImageElement) {
  const rw = Math.max(
    1,
    img.getBoundingClientRect().width || img.width || img.naturalWidth || 0,
  );
  // const w = img.naturalWidth || img.width || 0;
  // const h = img.naturalHeight || img.height || 0;
  const base = Math.round(rw * 0.1);
  const size = Math.max(10, Math.min(base, 40)); // 12px ~ 32px
  const tooSmall = rw < 80; // 너무 작으면 텍스트 숨김
  return { size, tooSmall, renderedWidth: rw };
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(n, max));
}

function mkOverlay(
  img: HTMLImageElement,
  elementId: string,
  state: 'loading' | 'blurred',
  text: string,
) {
  ensureOverlayCSS();
  const host = parentWrapForOverlay(img);
  const old = host.querySelector(
    `.cv-overlay[data-for="${CSS.escape(elementId)}"]`,
  );
  if (old) old.remove();

  const ov = document.createElement('div');
  ov.className = 'cv-overlay';
  ov.setAttribute('data-for', elementId);
  ov.setAttribute('data-state', state);

  const inner = document.createElement('div');
  inner.className = 'cv-overlay-inner';

  const { size, tooSmall, renderedWidth } = calcFontSizeFor(img);

  inner.style.fontSize = size + 'px';

  const sideGutter = Math.max(16, Math.round(renderedWidth * 0.06)); // 좌우 여유
  const preferred = Math.round(renderedWidth * 0.84); // 선호 폭(84%)
  const minWidth = 160; // 너무 좁지 않게
  const maxWidth = Math.max(40, renderedWidth - sideGutter); // 이미지보다 살짝 좁게
  const targetW = clamp(preferred, minWidth, maxWidth);

  // ⬇️ 적용: shrink-to-fit 방지하고 넓게 보이게!
  inner.style.width = `${targetW}px`;
  inner.style.maxWidth = `${maxWidth}px`;

  // (선택) 폰트 크기에 비례한 패딩 스케일
  const padY = Math.max(8, Math.round(size * 0.35));
  const padX = Math.max(12, Math.round(size * 0.7));
  inner.style.padding = `${padY}px ${padX}px`;

  if (state === 'loading') {
    img.classList.add('cv-blurred-temp');
    const spin = document.createElement('div');
    spin.className = 'cv-spinner';
    inner.appendChild(spin);
  }
  if (!tooSmall) {
    const label = document.createElement('span');
    label.className = 'cv-text';

    const lines = text.split('\n');

    // 첫 번째 줄
    if (lines[0]) {
      const first = document.createElement('span');
      first.textContent = lines[0];
      label.appendChild(first);
    }

    // 두 번째 줄 (있으면 small 처리)
    if (lines[1]) {
      const second = document.createElement('small');
      second.textContent = lines[1];
      label.appendChild(second);
    }

    inner.appendChild(label);
  }

  ov.appendChild(inner);
  host.appendChild(ov);
}

function removeOverlay(elementId: string) {
  const el = document.querySelector(
    `.cv-overlay[data-for="${CSS.escape(elementId)}"]`,
  );
  el?.remove();

  const im = document.querySelector(
    `img[data-cv-id="${CSS.escape(elementId)}"]`,
  ) as HTMLImageElement | null;
  im?.classList.remove('cv-blurred-temp');
}

function markPending(img: HTMLImageElement) {
  const id = ensureId(img);
  // 이미 걸려 있으면 스킵
  if (img.classList.contains('cv-blurred-temp')) return;
  img.classList.add('cv-blurred-temp'); // 즉시 흐리게
  mkOverlay(img, id, 'loading', '분석중…'); // 즉시 "분석중" 띄우기
}

export function applyImageDecisions(payload: ImageDecisionPayload) {
  ensureStyle();
  ensureOverlayCSS();

  for (const r of payload.results || []) {
    const img = document.querySelector(
      `img[data-cv-id="${CSS.escape(r.elementId)}"]`,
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
        img.classList.add('cv-blurred'); // 영구 블러

        const reason = r.shouldBlur
          ? `필터링 완료\n사유:${mapCategoryToKo(r.primaryCategory)}`
          : '필터링 완료';

        mkOverlay(img, r.elementId, 'blurred', reason);
      } else {
        img.classList.remove('cv-blurred'); // 원상복귀
      }
    }
  }
}

export function initImageBlur() {
  ensureStyle();
  ensureOverlayCSS();

  //
  Array.from(document.querySelectorAll('img'))
    .filter(inViewport)
    .forEach((img) => markPending(img as HTMLImageElement));

  scanViewportAndSend(); // 초기 스캔+전송
  observeLazyAndSendOnSettle(); // 지연/lazy 로드 정착 후 재전송
}
