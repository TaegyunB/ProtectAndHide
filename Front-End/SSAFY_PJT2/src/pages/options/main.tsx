// import React from "react";
import { createRoot } from 'react-dom/client';
import { useEffect, useState, useCallback } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';

type Settings = {
  showIcon?: boolean;
};

const DEFAULTS: Settings = { showIcon: true };

function Options() {
  const [loading, setLoading] = useState(true);
  const [showIcon, setShowIcon] = useState<boolean>(DEFAULTS.showIcon!);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // 초기 로드
  useEffect(() => {
    chrome.storage.sync.get(['settings'], (res) => {
      const s = (res.settings as Settings) || DEFAULTS;
      setShowIcon(s.showIcon !== false);
      setLoading(false);
    });
  }, []);

  // 저장(merge)
  const save = useCallback(async () => {
    try {
      setSaving(true);
      const { settings } = await chrome.storage.sync.get(['settings']);
      const merged: Settings = { ...(settings as Settings), showIcon };
      await chrome.storage.sync.set({ settings: merged });
      setSavedAt(Date.now());
    } finally {
      setSaving(false);
    }
  }, [showIcon]);

  return (
    <>
      <h1>Hello World</h1>
      <div
        style={{
          padding: 24,
          fontFamily:
            'system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, sans-serif',
        }}
      >
        <h2 style={{ margin: 0 }}>지킴 앤 하이드 설정</h2>
        <p style={{ color: '#667085', marginTop: 8, marginBottom: 20 }}>
          왼쪽 하단 아이콘 버튼 표시 여부를 설정합니다.
        </p>

        {loading ? (
          <div>불러오는 중…</div>
        ) : (
          <div
            style={{
              border: '1px solid #e5e7eb',
              borderRadius: 12,
              padding: 16,
              maxWidth: 560,
              background: '#fff',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ToggleButton
                isOn={showIcon}
                onToggle={() => setShowIcon(!showIcon)}
              />
              <span>아이콘 버튼 보이기</span>
            </div>

            <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
              <button
                onClick={save}
                disabled={saving}
                style={{
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid #d0d5dd',
                  background: 'white',
                  cursor: 'pointer',
                }}
              >
                {saving ? '저장 중…' : '저장'}
              </button>
              {savedAt && (
                <span style={{ color: '#16a34a', fontSize: 13 }}>
                  저장 완료!
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export default Options;

createRoot(document.getElementById('root')!).render(<Options />);
