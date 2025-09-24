// src/utils/commitSettings.ts
import {
  getSettings,
  updateSettings,
  type Settings,
  type ImageFilterSettings,
  type TextFilterSettings,
} from "./settings";

type OutgoingSettingsDoc = {
  type: "settingsDoc";
  settings: {
    serviceEnabled: boolean;
    showIcon: boolean;
    filteringEnabled: boolean;
    filterImage: string[];
    filterText: string[];
  };
  __meta?: { updatedAt: string };
};

// ---- 정규화: optional → required ----
function normalizeImage(
  base?: Partial<ImageFilterSettings>,
  patch?: Partial<ImageFilterSettings>
): ImageFilterSettings {
  const enabled = (patch?.enabled ?? base?.enabled ?? true) as boolean;
  const originalViewEnabled = (
    patch?.originalViewEnabled ?? base?.originalViewEnabled ?? true
  ) as boolean;
  const categories = enabled ? (patch?.categories ?? base?.categories ?? []) : [];
  return { enabled, originalViewEnabled, categories };
}

function normalizeText(
  base?: Partial<TextFilterSettings>,
  patch?: Partial<TextFilterSettings>
): TextFilterSettings {
  const enabled = (patch?.enabled ?? base?.enabled ?? true) as boolean;
  const originalViewEnabled = (
    patch?.originalViewEnabled ?? base?.originalViewEnabled ?? true
  ) as boolean;
  const categories = enabled ? (patch?.categories ?? base?.categories ?? []) : [];
  return { enabled, originalViewEnabled, categories };
}

// ---- Settings → 서버 전송 스키마 ----
function toOutgoingDoc(s: Settings): OutgoingSettingsDoc {
  const img = s.filterImage;
  const txt = s.filterText;

  const serviceEnabled   = s.serviceEnabled !== false;
  const showIcon         = s.showIcon !== false;       // UI 상태 그대로 (강제X)
  const filteringEnabled = s.filteringEnabled !== false;

  const filterImage: string[] = img && img.enabled ? (img.categories ?? []) : [];
  const filterText: string[]  = txt && txt.enabled ? (txt.categories ?? []) : [];

  return {
    type: "settingsDoc",
    settings: {
      serviceEnabled,
      showIcon,
      filteringEnabled,
      filterImage,
      filterText,
    },
    __meta: { updatedAt: new Date().toISOString() },
  };
}

/**
 * 확인 버튼에서 호출: 전체 설정을 서버로 전송.
 * 서버 브로드캐스트( settings-saved / settings-updated ) 또는 ACK 콜백 수신 시에만 저장.
 */
export async function commitSettingsUpdate(patch: Partial<Settings>) {
  const current = await getSettings();

  const merged: Settings = {
    ...current,
    ...patch,
    filterImage: normalizeImage(current.filterImage, patch.filterImage),
    filterText:  normalizeText(current.filterText,  patch.filterText),
  };

  const outgoing = toOutgoingDoc(merged);

  const reqId =
    (globalThis.crypto && "randomUUID" in globalThis.crypto)
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const ack = await new Promise<{ ok: boolean; data?: any; error?: string }>((resolve) => {
    chrome.runtime.sendMessage(
      {
        topic: "OFFSCREEN:SETTINGS_COMMIT",
        reqId,
        // ✅ 서버 구현과 맞춤(하이픈 네이밍)
        event: "settings-update",
        data: outgoing,
        timeoutMs: 7000,
      },
      (resp) => {
        const err = chrome.runtime?.lastError;
        if (err) return resolve({ ok: false, error: err.message });
        resolve(resp as any);
      }
    );
  });

  if (ack.ok && ack.data && (ack.data.status === "saved" || ack.data.status === "updated")) {
    await updateSettings(patch);
    return { ok: true, server: ack.data };
  }

  return { ok: false, error: ack.error || "Server rejected or invalid ACK", server: ack.data };
}
