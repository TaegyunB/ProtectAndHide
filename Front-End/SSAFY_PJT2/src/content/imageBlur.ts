import type { ImageDecisionPayload } from "../types/realtime";

function ensureStyle() {
  if (document.getElementById("cv-image-blur-style")) return;
  const style = document.createElement("style");
  style.id = "cv-image-blur-style";
  style.textContent = `
  img[data-cv-id].cv-blurred {
    filter: blur(16px) saturate(0.7) brightness(0.9) !important;
    transition: filter .2s ease;
  }
`;
  document.documentElement.appendChild(style);
}

export function applyImageDecisions(payload: ImageDecisionPayload) {
  ensureStyle();
  for (const r of payload.results || []) {
    const el = document.querySelector(`img[data-cv-id="${CSS.escape(r.elementId)}"]`) as HTMLImageElement | null;
    if (!el) continue;
    if (r.shouldBlur) el.classList.add("cv-blurred");
    else el.classList.remove("cv-blurred");
  }
}
