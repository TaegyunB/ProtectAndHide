import React, { useEffect, useState, useCallback } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';
import { theme } from '../../styles/theme';

type Settings = {
  showIcon?: boolean;
  syncEnabled?: boolean;
  filteringEnabled?: boolean;
};

const DEFAULTS: Settings = {
  showIcon: true,
  syncEnabled: true,
  filteringEnabled: true,
};

const SettingsPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [showIcon, setShowIcon] = useState<boolean>(DEFAULTS.showIcon!);
  const [syncEnabled, setSyncEnabled] = useState<boolean>(
    DEFAULTS.syncEnabled!,
  );
  const [filteringEnabled, setFilteringEnabled] = useState<boolean>(
    DEFAULTS.filteringEnabled!,
  );

  // 초기 로드
  useEffect(() => {
    chrome.storage.sync.get(['settings'], (res) => {
      const s = (res.settings as Settings) || DEFAULTS;
      setShowIcon(s.showIcon !== false);
      setSyncEnabled(s.syncEnabled !== false);
      setFilteringEnabled(s.filteringEnabled !== false);
      setLoading(false);
    });
  }, []);

  // 자동 저장 함수
  const saveSettings = useCallback(async (updates: Partial<Settings>) => {
    try {
      const { settings } = await chrome.storage.sync.get(['settings']);
      const merged: Settings = {
        ...(settings as Settings),
        ...updates,
      };
      await chrome.storage.sync.set({ settings: merged });
    } catch (error) {
      console.error('설정 저장 실패:', error);
    }
  }, []);

  // 동기화 토글 핸들러
  const handleSyncToggle = useCallback(() => {
    const newValue = !syncEnabled;
    setSyncEnabled(newValue);
    saveSettings({ syncEnabled: newValue });
  }, [syncEnabled, saveSettings]);

  // 필터링 토글 핸들러
  const handleFilteringToggle = useCallback(() => {
    const newValue = !filteringEnabled;
    setFilteringEnabled(newValue);
    saveSettings({ filteringEnabled: newValue });
  }, [filteringEnabled, saveSettings]);

  // 아이콘 토글 핸들러
  const handleIconToggle = useCallback(() => {
    const newValue = !showIcon;
    setShowIcon(newValue);
    saveSettings({ showIcon: newValue });
  }, [showIcon, saveSettings]);

  return (
    <div>
      <h2 className="text-3xl font-bold mb-6">일반 설정</h2>
      {/* <p className="text-my-grey mb-6">
        확장 프로그램의 기본 설정을 관리합니다.
      </p> */}

      {loading ? (
        <div>불러오는 중…</div>
      ) : (
        <div className="space-y-4">
          {/* 동기화 설정 */}
          <div className={`p-4 rounded-3xl bg-${theme.myBoxGrey}`}>
            <div className="flex items-center justify-between">
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-my-black mb-1">
                  동기화 설정
                </h3>
                <p className="text-sm text-my-grey">동기화를 활성화합니다.</p>
              </div>
              <div className="mr-8">
                <ToggleButton isOn={syncEnabled} onToggle={handleSyncToggle} />
              </div>
            </div>
          </div>

          {/* 필터링 활성화 */}
          <div className={`p-4 rounded-3xl bg-${theme.myBoxGrey}`}>
            <div className="flex items-center justify-between">
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-my-black mb-1">
                  필터링 활성화
                </h3>
                <p className="text-sm text-my-grey">
                  전체 필터링을 활성화합니다.
                </p>
              </div>
              <div className="mr-8">
                <ToggleButton
                  isOn={filteringEnabled}
                  onToggle={handleFilteringToggle}
                />
              </div>
            </div>
          </div>

          {/* 아이콘 버튼 활성화 */}
          <div className={`p-4 rounded-3xl bg-${theme.myBoxGrey}`}>
            <div className="flex items-center justify-between">
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-my-black mb-1">
                  아이콘 버튼 활성화
                </h3>
                <p className="text-sm text-my-grey">
                  웹페이지 왼쪽 하단의 플로팅 아이콘 버튼을 활성화합니다.
                  <br />
                  활성화 시, 왼쪽 하단에 아이콘이 뜹니다.
                </p>
              </div>
              <div className="mr-8">
                <ToggleButton isOn={showIcon} onToggle={handleIconToggle} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
