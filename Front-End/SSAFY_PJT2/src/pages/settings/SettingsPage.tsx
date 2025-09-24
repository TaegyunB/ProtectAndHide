// src/pages/settings/SettingsPage.tsx
import React, { useEffect, useState, useCallback } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';
import SnackBar from '../../components/commons/SnackBar';
import { useToggleChanges } from '../../hooks/useToggleChanges';
import { theme } from '../../styles/theme';
import {
  getSettings,
  initSettings,
  type Settings,
} from '../../utils/settings';
import { commitSettingsUpdate } from '../../utils/commitSettings';

const DEFAULTS: Required<Pick<Settings, 'showIcon' | 'filteringEnabled'>> = {
  showIcon: true,
  filteringEnabled: true,
};

const SettingsPage: React.FC = () => {
  const [loading, setLoading] = useState(true);

  // UI state
  const [showIcon, setShowIcon] = useState<boolean>(DEFAULTS.showIcon);
  const [filteringEnabled, setFilteringEnabled] = useState<boolean>(DEFAULTS.filteringEnabled);

  // 원본(확정 저장된 값) - ACK 성공 시에만 갱신
  const [originalShowIcon, setOriginalShowIcon] = useState<boolean>(DEFAULTS.showIcon);
  const [originalFilteringEnabled, setOriginalFilteringEnabled] = useState<boolean>(DEFAULTS.filteringEnabled);

  const { 
    showSnackbar, 
    addPendingChange, 
    confirmChanges, 
    getSnackbarMessage 
  } = useToggleChanges();

  // 초기 로드 (동기화 병합 포함)
  useEffect(() => {
    (async () => {
      try {
        await initSettings();
        const s = await getSettings();
        const loadedShowIcon = s.showIcon !== false;
        const loadedFilteringEnabled = s.filteringEnabled !== false;
        setShowIcon(loadedShowIcon);
        setFilteringEnabled(loadedFilteringEnabled);
        setOriginalShowIcon(loadedShowIcon);
        setOriginalFilteringEnabled(loadedFilteringEnabled);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // ---- 토글 핸들러 (로컬 상태만 변경; 저장은 "확인"에서 한 번에) ----
  const handleFilteringToggle = useCallback(() => {
    const next = !filteringEnabled;
    setFilteringEnabled(next);

    // 확인 대기열에만 추가 (여기서는 실제 저장 X)
    addPendingChange(
      'filteringEnabled',
      next,
      originalFilteringEnabled,
      () => Promise.resolve() // 확인 시 한 번에 커밋하므로 여기서는 no-op
    );
  }, [filteringEnabled, originalFilteringEnabled, addPendingChange]);

  const handleIconToggle = useCallback(() => {
    const next = !showIcon;
    setShowIcon(next);

    addPendingChange(
      'showIcon',
      next,
      originalShowIcon,
      () => Promise.resolve()
    );
  }, [showIcon, originalShowIcon, addPendingChange]);

  // ---- "확인"에서 한 번에 소켓 커밋 ----
  const handleConfirmAll = useCallback(async () => {
    // 롤백을 위한 백업
    const prev = {
      showIcon: originalShowIcon,
      filteringEnabled: originalFilteringEnabled,
    };

    const patch: Partial<Settings> = {
      showIcon,
      filteringEnabled,
      // (이 페이지는 일반 설정만 다룸. 이미지/텍스트 카테고리는 다른 페이지에서 별도 커밋)
    };

    console.log('[OPTIONS] settings commit start (single payload)', patch);
    const res = await commitSettingsUpdate(patch);

    if (res.ok) {
      console.log('[OPTIONS] settings committed OK:', res.server);
      // 서버 ACK 성공 → 원본 갱신
      setOriginalShowIcon(showIcon);
      setOriginalFilteringEnabled(filteringEnabled);
      // 스낵바 닫기
      confirmChanges();
    } else {
      console.error('[OPTIONS] settings commit failed:', res.error || res.server);
      // 롤백
      setShowIcon(prev.showIcon);
      setFilteringEnabled(prev.filteringEnabled);
      // 스낵바 닫기 (원하면 실패 메시지 토스트/스낵바 추가)
      confirmChanges();
    }
  }, [
    showIcon,
    filteringEnabled,
    originalShowIcon,
    originalFilteringEnabled,
    confirmChanges,
  ]);

  return (
    <div>
      <h2 className="text-3xl font-bold mb-6">일반 설정</h2>

      {loading ? (
        <div>불러오는 중…</div>
      ) : (
        <div className="space-y-4">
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

      {/* 스낵바 */}
      <SnackBar
        isVisible={showSnackbar}
        message={getSnackbarMessage()}
        onConfirm={handleConfirmAll} // ✅ 여기서 한 번에 소켓 커밋
      />
    </div>
  );
};

export default SettingsPage;
