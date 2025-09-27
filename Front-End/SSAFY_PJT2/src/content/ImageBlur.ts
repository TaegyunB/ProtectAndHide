import type {
  ImageDecisionPayload,
  ImageBatchPayload,
  ImageItem,
} from '../types/realtime';
import { emitImageBatch } from './ipc/emits';

const MAX_BYTES = 1_000_000;
const SUPPORTED = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/tiff',
];
const genReqId = () =>
  'req_' +
  Date.now().toString(36) +
  '_' +
  Math.random().toString(36).slice(2, 8);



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


const YT_OK_HOSTS = ["www.youtube.com", "m.youtube.com", "youtube.com"];

const isYouTube = () => YT_OK_HOSTS.includes(location.hostname);

function getTargetImages(): HTMLImageElement[] {
  if (isYouTube()) {
    // 유튜브 썸네일만 타겟 (섞이지 않게)
    return Array.from(
      document.querySelectorAll<HTMLImageElement>(
        // 1) img 자체가 ytCoreImageHost 인 경우 + 2) 컨테이너 안의 실제 img
        'img.ytCoreImageHost, .ytCoreImageHost img'
      )
    );
  }
  // 일반 페이지는 모든 IMG
  return Array.from(document.querySelectorAll('img'));
}

// === Concurrency & Backpressure ===
const MAX_CONCURRENCY = 12;      // 동시에 처리할 IMG 개수
const PENDING_TTL_MS = 5000;    // "분석중…" 최대 유지 시간
const VIEWPORT_SETTLE_MS = 180; // 스크롤 직후 화면 정착 대기

let inflightCount = 0;
// elementId -> { key, timerId }
const inflightMeta = new Map<string, { key: string; timerId: number | null }>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function beginLoading(elementId: string, key: string, img: HTMLImageElement) {
  inflightKeyById.set(elementId, key);

  // 기존 타이머 제거
  const prev = inflightMeta.get(elementId);
  if (prev?.timerId) clearTimeout(prev.timerId);

  // 임시블러 + 오버레이(이미 있으면 mkOverlay가 교체)
  img.setAttribute('data-cv-armed', '1');
  img.classList.add('cv-blurred-temp');
  mkOverlay(img, elementId, 'loading', '분석중…');

  // TTL 후 자동 정리 (뷰포트 밖이면 제거)
  const timerId = window.setTimeout(() => {
    const still = inflightKeyById.get(elementId) === key;
    const inView = inViewport(img);
    if (!inView || !still) {
      try { removeOverlay(elementId); } catch {}
      img.classList.remove('cv-blurred-temp');
      inflightKeyById.delete(elementId);
      inflightMeta.delete(elementId);
      doneKeys.delete(processKeyFor(img))
    }
  }, PENDING_TTL_MS);

  inflightMeta.set(elementId, { key, timerId });
}

function endLoading(elementId: string) {
  inflightKeyById.delete(elementId);
  const m = inflightMeta.get(elementId);
  if (m?.timerId) clearTimeout(m.timerId);
  inflightMeta.delete(elementId);
}

function invalidateIfKeyChanged(img: HTMLImageElement, newKey: string) {
  const elementId = img.dataset.cvId!;
  const prevKey = inflightKeyById.get(elementId);
  if (prevKey && prevKey !== newKey) {
    endLoading(elementId);
    try { removeOverlay(elementId); } catch {}
    img.classList.remove('cv-blurred-temp');
  }
}




// 항상 JPEG로 변환 시도하되, 불가 시 원본 Blob 반환 (백엔드에서 sharp로 변환)
async function blobFromImg(img: HTMLImageElement): Promise<Blob | null> {
  const src = img.currentSrc || img.src || "";
  if (!src) return null;

  // 1) 우선 DOM 이미지를 직접 캔버스에 그려보기 (빠름, 되면 바로 JPEG)
  try {
    if (img.naturalWidth && img.naturalHeight) {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("no-ctx");
      ctx.drawImage(img, 0, 0);
      const jpeg = await new Promise<Blob | null>(res =>
        c.toBlob(b => res(b), "image/jpeg", 0.9)
      );
      if (jpeg) return jpeg;
    }
  } catch { /* tainted일 수 있음 → fetch 경로로 */ }

  // 2) fetch로 원본을 가져와서(Blob는 same-origin 취급) 디코드→캔버스→JPEG
  try {
    const r = await fetch(src, { mode: "cors", credentials: "omit" });
    if (!r.ok) throw new Error("fetch-fail");
    const blob = await r.blob();

    // 2-1) createImageBitmap 경로 (빠르고 넓게 지원)
    try {
      const bmp = await createImageBitmap(blob);
      const c = document.createElement("canvas");
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("no-ctx");
      ctx.drawImage(bmp, 0, 0);
      bmp.close?.();
      const jpeg = await new Promise<Blob | null>(res =>
        c.toBlob(b => res(b), "image/jpeg", 0.9)
      );
      if (jpeg) return jpeg;
    } catch {
      // 2-2) WebCodecs ImageDecoder (AVIF 안전빵)
      // @ts-ignore
      if ("ImageDecoder" in window) {
        // @ts-ignore
        const dec = new ImageDecoder({ data: blob, type: blob.type || "image/avif" });
        const { image } = await dec.decode();
        const c = document.createElement("canvas");
        c.width = image.displayWidth; c.height = image.displayHeight;
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error("no-ctx");
        // @ts-ignore
        if ("close" in image) image.close?.();
        // drawImage는 VideoFrame/ImageBitmap 필요 → bitmap으로 포장
        const fr = await createImageBitmap(blob);
        ctx.drawImage(fr, 0, 0);
        fr.close?.();
        const jpeg = await new Promise<Blob | null>(res =>
          c.toBlob(b => res(b), "image/jpeg", 0.9)
        );
        if (jpeg) return jpeg;
      }
      throw new Error("decode-fail");
    }
  } catch {
    // 3) 마지막 폴백: 그래도 안되면 원본을 그대로 리턴 (서버 sharp 변환)
    try {
      const r = await fetch(src, { mode: "cors", credentials: "omit" });
      if (!r.ok) return null;
      return await r.blob(); // mime은 avif/heic일 수 있음
    } catch {
      return null;
    }
  }

  return null;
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


const MIN_RENDER_W = 128;      // 화면에 보이는 최소 가로(px)
const MIN_RENDER_H = 128;      // 화면에 보이는 최소 세로(px)
const MIN_RENDER_AREA = 128 * 128; // 면적 기준 (선택)

function isTooSmallToAnalyze(img: HTMLImageElement): boolean {
  const r = img.getBoundingClientRect();   // 렌더된 크기 기준으로 판정
  const rw = r.width || img.width || img.naturalWidth || 0;
  const rh = r.height || img.height || img.naturalHeight || 0;

  // data-attr로 강제 분석/무시도 가능
  if (img.dataset.cvForce === '1') return false;  // 강제 분석
  if (img.dataset.cvIgnore === '1') return true;  // 무시

  // 한 변이 너무 작거나, 전체 면적이 작으면 스킵
  if (rw < MIN_RENDER_W || rh < MIN_RENDER_H) return true;
  if (rw * rh < MIN_RENDER_AREA) return true;

  return false;
}


async function scanViewportAndSend() {
  await sleep(VIEWPORT_SETTLE_MS);

  const pageUrl = location.href;
  const imgs = getTargetImages().filter(inViewport);
  // const imgs = Array.from(document.querySelectorAll('img')).filter(inViewport);
  if (!imgs.length) return;
  if (inflightCount >= MAX_CONCURRENCY) return;

  const items: ImageItem[] = [];
  const debugLogs: any[] = [];   // 👈 디버그용 배열

  for (const img of imgs as HTMLImageElement[]) {
    if (isTooSmallToAnalyze(img)) continue; 
    const elementId = ensureId(img);
    const key = processKeyFor(img);

    if (doneKeys.has(key)) continue;
    if (inflightKeyById.get(elementId) === key) continue;

    invalidateIfKeyChanged(img, key);
    if (inflightCount + items.length >= MAX_CONCURRENCY) break;

    const blob = await blobFromImg(img);
    if (!blob) continue;
    const mimeType = blob.type || 'image/jpeg';
    if (!SUPPORTED.includes(mimeType)) continue;
    if (blob.size > MAX_BYTES) continue;

    beginLoading(elementId, key, img);

    const ab = await blob.arrayBuffer();

    // 앞 8바이트 헥스
    const head = Array.from(new Uint8Array(ab.slice(0, 8)))
      .map(b => b.toString(16).padStart(2, "0"))
      .join(" ");

    if (
      !(
        head.startsWith("ff d8 ff") ||     // JPEG
        head.startsWith("89 50 4e 47") ||  // PNG
        head.startsWith("52 49 46 46")     // WEBP (RIFF....WEBP)
      )
    ) {
      console.warn("[CONTENT] skip non-image resource", head, img.currentSrc);
      continue;
    }

    items.push({
      elementId,
      mimeType,
      size: blob.size,
      pageUrl,
      imageMetadata: {
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        alt: img.alt || null,
        src: img.currentSrc || img.src || null,
      },
      imageData: ab,
    } as any);

    // 👇 디버그 로그에 저장
    debugLogs.push({
      id: elementId,
      mime: mimeType,
      size: blob.size,
      head,
      src: (img.currentSrc || img.src || "").slice(0, 120)
    });
  }

  if (!items.length) return;

  // ==== ✅ 여기서 한 
  // ===================================

  inflightCount += items.length;

  const payload: ImageBatchPayload = {
    url: pageUrl,
    ts: Date.now(),
    images: items,
    reqId: genReqId(),
  };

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
            markPending(img as HTMLImageElement); // 중첩 추가 즉시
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
          markPending(t as HTMLImageElement); // src 변하면 즉시 "분석중"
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
  [data-cv-wrap="1"] { position:relative !important; display:inline-block !important; }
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
            }
            .cv-spinner {
              width: 1em; height: 1em; border-radius: 50%;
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
  parent.setAttribute('data-cv-wrap', '1');
  const s = parent as HTMLElement;
  if (getComputedStyle(s).position === 'static') s.style.position = 'relative';
  // 부모가 이미지 너비를 따르도록
  s.style.display = 'inline-block';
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

  // 🔧 IMG 실제 렌더 크기에 맞춤
  const r = img.getBoundingClientRect();
  (ov as HTMLElement).style.width = r.width + 'px';
  (ov as HTMLElement).style.height = r.height + 'px';
  (ov as HTMLElement).style.pointerEvents = 'none';
  ov.style.left = '0';
  ov.style.top = '0';
  ov.style.right = 'auto';
  ov.style.bottom = 'auto';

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
    // 동시성 카운터 감소 & 로딩 메타 정리
    inflightCount = Math.max(0, inflightCount - 1);
    endLoading(r.elementId);

    const img = document.querySelector(
      `img[data-cv-id="${CSS.escape(r.elementId)}"]`,
    ) as HTMLImageElement | null;

    if (img) {
      const keyNow = processKeyFor(img);
      doneKeys.add(keyNow);
    }
    inflightKeyById.delete(r.elementId);

    // 1) 로딩 제거
    removeOverlay(r.elementId);

    // 2) 최종 블러/해제
    if (img) {
      if (r.shouldBlur) {
        img.classList.add('cv-blurred');      // 영구 블러
        img.classList.remove('cv-blurred-temp');
        const reason = `필터링 완료\n사유:${mapCategoryToKo(r.primaryCategory)}`;
        mkOverlay(img, r.elementId, 'blurred', reason);
      } else {
        img.classList.remove('cv-blurred');
        img.classList.remove('cv-blurred-temp');
      }
    }
  }
}

export function initImageBlur() {
  ensureStyle();
  ensureOverlayCSS();

  
  scanViewportAndSend(); // 초기 스캔+전송
  observeLazyAndSendOnSettle(); // 지연/lazy 로드 정착 후 재전송
}
