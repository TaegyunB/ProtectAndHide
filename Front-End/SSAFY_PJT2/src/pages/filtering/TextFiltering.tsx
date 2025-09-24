import React, { useEffect, useState, useCallback } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';
import SnackBar from '../../components/commons/SnackBar';
import { useToggleChanges } from '../../hooks/useToggleChanges';
import { theme } from '../../styles/theme';
import {
  getSettings,
  initSettings,
  type TextFilterSettings,
  type TextFilterCategory,
  ALL_TEXT_CATEGORIES,
} from '../../utils/settings';
import { commitSettingsUpdate } from '../../utils/commitSettings';

const TXT_DEFAULTS: TextFilterSettings = {
  enabled: true,
  originalViewEnabled: true,
  categories: [...ALL_TEXT_CATEGORIES],
};

const CATEGORY_LABELS: Record<TextFilterCategory, string> = {
  POLITICS: '정치',
  INSULT: '욕설·비난',
  SEXUAL: '성적 컨텐츠',
  ADS: '광고·봇',
  VIOLENCE: '폭력'
};

const TextFiltering: React.FC = () => {
  const [loading, setLoading] = useState(true);

  // UI state
  const [enabled, setEnabled] = useState<boolean>(TXT_DEFAULTS.enabled);
  const [originalViewEnabled, setOriginalViewEnabled] = useState<boolean>(TXT_DEFAULTS.originalViewEnabled);
  const [categories, setCategories] = useState<TextFilterCategory[]>(TXT_DEFAULTS.categories);

  // 원본(ACK 성공 시에만 갱신)
  const [origEnabled, setOrigEnabled] = useState<boolean>(TXT_DEFAULTS.enabled);
  const [origOriginalViewEnabled, setOrigOriginalViewEnabled] = useState<boolean>(TXT_DEFAULTS.originalViewEnabled);
  const [origCategories, setOrigCategories] = useState<TextFilterCategory[]>(TXT_DEFAULTS.categories);

  const {
    showSnackbar,
    addPendingChange,
    confirmChanges,
    getSnackbarMessage,
  } = useToggleChanges();

  // 초기 로드
  useEffect(() => {
    (async () => {
      await initSettings();
      const s = await getSettings();
      const loaded: TextFilterSettings = {
        ...TXT_DEFAULTS,
        ...(s.filterText ?? {}),
        categories:
          s.filterText?.enabled === false
            ? []
            : (s.filterText?.categories ?? TXT_DEFAULTS.categories),
      };
      setEnabled(loaded.enabled);
      setOriginalViewEnabled(loaded.originalViewEnabled);
      setCategories(loaded.categories);

      setOrigEnabled(loaded.enabled);
      setOrigOriginalViewEnabled(loaded.originalViewEnabled);
      setOrigCategories(loaded.categories);

      setLoading(false);
    })();
  }, []);

  // chrome.storage 외부 변경 반영
  useEffect(() => {
    const onChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string,
    ) => {
      if ((area === 'local' || area === 'sync') && changes.settingsDoc) {
        const s = changes.settingsDoc.newValue?.settings;
        if (s?.filterText) {
          const txt: TextFilterSettings = {
            ...TXT_DEFAULTS,
            ...s.filterText,
            categories:
              s.filterText.enabled === false
                ? []
                : (s.filterText.categories ?? []),
          };
          setEnabled(txt.enabled);
          setOriginalViewEnabled(txt.originalViewEnabled);
          setCategories(txt.categories);
        }
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  // --- 로컬 상태만 변경 (확인에서 한 번에 소켓 커밋) ---
  const onToggleEnabled = useCallback(() => {
    const next = !enabled;
    setEnabled(next);
    addPendingChange('text.enabled', next, origEnabled, () => Promise.resolve());

    if (!next) {
      setCategories([]);
    } else if (categories.length === 0) {
      setCategories([...ALL_TEXT_CATEGORIES]);
    }
  }, [enabled, origEnabled, categories, addPendingChange]);

  const onToggleOriginalView = useCallback(() => {
    const next = !originalViewEnabled;
    setOriginalViewEnabled(next);
    addPendingChange('text.originalViewEnabled', next, origOriginalViewEnabled, () => Promise.resolve());
  }, [originalViewEnabled, origOriginalViewEnabled, addPendingChange]);

  const onToggleCategory = useCallback((cat: TextFilterCategory) => {
    let nextCats: TextFilterCategory[];
    if (categories.includes(cat)) {
      nextCats = categories.filter((c) => c !== cat);
    } else {
      nextCats = [...categories, cat];
    }
    setCategories(nextCats);

    const wasOn = origCategories.includes(cat);
    addPendingChange(`text.category.${cat}`, nextCats.includes(cat), wasOn, () => Promise.resolve());
  }, [categories, origCategories, addPendingChange]);

  // --- 확인: 한 번에 소켓 커밋 ---
  const onConfirm = useCallback(async () => {
    const patch = {
      filterText: {
        enabled,
        originalViewEnabled,
        categories: enabled ? categories : [],
      },
    };

    console.log('[OPTIONS][TXT] commit start', patch);
    const res = await commitSettingsUpdate(patch);
    if (res.ok) {
      console.log('[OPTIONS][TXT] commit OK', res.server);
      setOrigEnabled(enabled);
      setOrigOriginalViewEnabled(originalViewEnabled);
      setOrigCategories(enabled ? categories : []);
      confirmChanges();
    } else {
      console.error('[OPTIONS][TXT] commit FAIL', res.error || res.server);
      setEnabled(origEnabled);
      setOriginalViewEnabled(origOriginalViewEnabled);
      setCategories(origCategories);
      confirmChanges();
    }
  }, [enabled, originalViewEnabled, categories, origEnabled, origOriginalViewEnabled, origCategories, confirmChanges]);

  if (loading) return <div>불러오는 중…</div>;

  return (
    <div>
      {/* 텍스트 필터링 전체 */}
      <div className={`p-4 rounded-3xl bg-${theme.myBoxGrey} mb-4`}>
        <div className="flex items-center justify-between">
          <div className="ml-4">
            <h3 className={`text-lg font-semibold text-${theme.myBlack} mb-1`}>
              텍스트 필터링 설정
            </h3>
            <p className={`text-sm text-${theme.myGrey}`}>
              AI 기반 텍스트 필터링이 적용됩니다.
            </p>
          </div>
          <div className="mr-8">
            <ToggleButton isOn={enabled} onToggle={onToggleEnabled} />
          </div>
        </div>
      </div>

      {/* 원본 보기 */}
      <div className={`p-4 rounded-3xl bg-${theme.myBoxGrey} mb-8`}>
        <div className="flex items-center justify-between">
          <div className="ml-4">
            <h3 className={`text-lg font-semibold text-${theme.myBlack} mb-1`}>
              클릭 시 원본 보기
            </h3>
            <p className={`text-sm text-${theme.myGrey}`}>
              AI가 텍스트를 가려서 표시하며, 클릭 시 원본을 확인할 수 있습니다.
            </p>
          </div>
          <div className="mr-8">
            <ToggleButton isOn={originalViewEnabled} onToggle={onToggleOriginalView} />
          </div>
        </div>
      </div>

      {/* 개별 카테고리 */}
      <div className={`rounded-3xl bg-${theme.myBoxGrey} overflow-hidden`}>
        {ALL_TEXT_CATEGORIES.map((cat, idx, arr) => (
          <div
            key={cat}
            className={`flex items-center py-4 px-8 ${idx < arr.length - 1 ? 'border-b border-gray-200' : ''}`}
          >
            <span className={`text-xl text-${theme.myBlack} ml-2`}>
              {CATEGORY_LABELS[cat]}
            </span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={categories.includes(cat)}
                onToggle={() => onToggleCategory(cat)}
              />
            </div>
          </div>
        ))}
      </div>

      {/* 스낵바 */}
      <SnackBar
        isVisible={showSnackbar}
        message={getSnackbarMessage()}
        onConfirm={onConfirm}
      />
    </div>
  );
};

export default TextFiltering;
