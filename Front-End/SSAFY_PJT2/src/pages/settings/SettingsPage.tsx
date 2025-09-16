import React, { useEffect, useState, useCallback } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';

type Settings = {
  showIcon?: boolean;
};

const DEFAULTS: Settings = { showIcon: true };

const SettingsPage: React.FC = () => {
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
    <div>
      <h2 className="text-lg font-semibold mb-2">일반 설정</h2>
      <p className="text-my-grey mb-6">
        왼쪽 하단 아이콘 버튼 표시 여부를 설정합니다.
      </p>

      {loading ? (
        <div>불러오는 중…</div>
      ) : (
        <div className="border border-line-grey rounded-xl p-4 max-w-2xl bg-my-white">
          <div className="flex items-center gap-3">
            <ToggleButton
              isOn={showIcon}
              onToggle={() => setShowIcon(!showIcon)}
            />
            <span>아이콘 버튼 보이기</span>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              onClick={save}
              disabled={saving}
              className="px-3 py-2 rounded-lg border border-line-grey bg-my-white cursor-pointer hover:bg-box-grey transition-colors"
            >
              {saving ? '저장 중…' : '저장'}
            </button>
            {savedAt && (
              <span className="text-green-600 text-sm">저장 완료!</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
