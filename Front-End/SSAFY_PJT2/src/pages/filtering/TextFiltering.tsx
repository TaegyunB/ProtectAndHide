import React, { useEffect, useState, useCallback, useRef } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';
import SnackBar from '../../components/commons/SnackBar';
import { useToggleChanges } from '../../hooks/useToggleChanges';
import { theme } from '../../styles/theme';
import {
  getSettings,
  initSettings,
  updateSettings,
  type Settings,
  type TextFilterSettings,
  type TextFilterCategory,
  ALL_TEXT_CATEGORIES,
} from '../../utils/settings';
import { commitSettingsUpdate } from '../../utils/commitSettings';

type IncomingMsg = { topic?: string; [key: string]: unknown };

const TXT_DEFAULTS: TextFilterSettings = {
  enabled: true,
  originalViewEnabled: true,
  categories: [...ALL_TEXT_CATEGORIES],
};

// 실제 프로젝트 라벨과 맞춰주세요 (예: POLITICS: '정치', INSULT: '욕설·비난', ...)
const CATEGORY_LABELS: Record<TextFilterCategory, string> = {
  POLITICS: '정치',
  INSULT: '욕설·비난',
  SEXUAL: '성적 컨텐츠',
  AD: '광고·봇',
  VIOLENCE: '폭력',
};

const TextFiltering: React.FC = () => {
  const [loading, setLoading] = useState(true);

  // UI 상태
  const [enabled, setEnabled] = useState<boolean>(TXT_DEFAULTS.enabled);
  const [originalViewEnabled, setOriginalViewEnabled] = useState<boolean>(
    TXT_DEFAULTS.originalViewEnabled,
  );
  const [categories, setCategories] = useState<TextFilterCategory[]>(
    TXT_DEFAULTS.categories,
  );

  // 원본(ACK 성공 시에만 갱신)
  const [origEnabled, setOrigEnabled] = useState<boolean>(TXT_DEFAULTS.enabled);
  const [origOriginalViewEnabled, setOrigOriginalViewEnabled] =
    useState<boolean>(TXT_DEFAULTS.originalViewEnabled);
  const [origCategories, setOrigCategories] = useState<TextFilterCategory[]>(
    TXT_DEFAULTS.categories,
  );

  // 서버에 보낸 "완전한 Settings" 보관
  const pendingSaveRef = useRef<Settings | null>(null);

  const { showSnackbar, addPendingChange, confirmChanges, getSnackbarMessage } =
    useToggleChanges();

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
            : s.filterText?.categories ?? TXT_DEFAULTS.categories,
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

  // 오프스크린 → 서버 푸시 이벤트 수신 (성공/실패 처리)
  useEffect(() => {
    const onMsg = async (msg: unknown) => {
      const m = msg as IncomingMsg;

      if (m?.topic === 'OFFSCREEN:SETTINGS_ACK') {
        if (pendingSaveRef.current) {
          try {
            await updateSettings(pendingSaveRef.current); // 영구 저장
            const fin = pendingSaveRef.current;
            const txt = fin.filterText ?? TXT_DEFAULTS;

            setEnabled(!!txt.enabled);
            setOriginalViewEnabled(!!txt.originalViewEnabled);
            setCategories(txt.categories ?? []);

            setOrigEnabled(!!txt.enabled);
            setOrigOriginalViewEnabled(!!txt.originalViewEnabled);
            setOrigCategories(txt.categories ?? []);
          } finally {
            pendingSaveRef.current = null;
          }
        }
        confirmChanges();
      }

      if (m?.topic === 'OFFSCREEN:SETTINGS_ERROR') {
        const cur = await getSettings();
        const txt = {
          ...TXT_DEFAULTS,
          ...(cur.filterText ?? {}),
          categories:
            cur.filterText?.enabled === false
              ? []
              : cur.filterText?.categories ?? TXT_DEFAULTS.categories,
        };

        setEnabled(txt.enabled);
        setOriginalViewEnabled(txt.originalViewEnabled);
        setCategories(txt.categories);

        setOrigEnabled(txt.enabled);
        setOrigOriginalViewEnabled(txt.originalViewEnabled);
        setOrigCategories(txt.categories);

        pendingSaveRef.current = null;
        confirmChanges();
      }
    };

    chrome.runtime.onMessage.addListener(onMsg);
    return () => chrome.runtime.onMessage.removeListener(onMsg);
  }, [confirmChanges]);

  // 토글 핸들러
  const handleEnabledToggle = useCallback(() => {
    const next = !enabled;
    setEnabled(next);
    addPendingChange('filterText.enabled', next, origEnabled, () =>
      Promise.resolve(),
    );
  }, [enabled, origEnabled, addPendingChange]);

  const handleOriginalViewToggle = useCallback(() => {
    const next = !originalViewEnabled;
    setOriginalViewEnabled(next);
    addPendingChange(
      'filterText.originalViewEnabled',
      next,
      origOriginalViewEnabled,
      () => Promise.resolve(),
    );
  }, [originalViewEnabled, origOriginalViewEnabled, addPendingChange]);

  const handleCategoryToggle = useCallback(
    (cat: TextFilterCategory) => {
      const next = categories.includes(cat)
        ? categories.filter((c) => c !== cat)
        : [...categories, cat];
      setCategories(next);
      addPendingChange('filterText.categories', next, origCategories, () =>
        Promise.resolve(),
      );
    },
    [categories, origCategories, addPendingChange],
  );

  const handleConfirmAll = useCallback(async () => {
    const cur = await getSettings();
    const full: Settings = {
      ...cur,
      filterText: { enabled, originalViewEnabled, categories },
    };
    pendingSaveRef.current = full;
    await commitSettingsUpdate(full);
  }, [enabled, originalViewEnabled, categories]);

  if (loading) return <div>불러오는 중…</div>;

  return (
    <div>
      <h2 className="text-3xl font-bold mb-6">텍스트 필터링</h2>

      {/* 필터링 ON/OFF */}
      <div className={`p-4 rounded-3xl bg-${theme.myBoxGrey}`}>
        <div className="flex items-center justify-between">
          <span>텍스트 필터링 사용</span>
          <ToggleButton isOn={enabled} onToggle={handleEnabledToggle} />
        </div>
      </div>

      {/* 원본 보기 */}
      <div className={`p-4 rounded-3xl bg-${theme.myBoxGrey} mt-4`}>
        <div className="flex items-center justify-between">
          <span>원본 텍스트 보기 허용</span>
          <ToggleButton
            isOn={originalViewEnabled}
            onToggle={handleOriginalViewToggle}
          />
        </div>
      </div>

      {/* 카테고리 선택 */}
      <div className="grid grid-cols-2 gap-2 mt-4">
        {ALL_TEXT_CATEGORIES.map((cat) => (
          <label key={cat} className="flex items-center space-x-2">
            <input
              type="checkbox"
              checked={categories.includes(cat)}
              onChange={() => handleCategoryToggle(cat)}
            />
            <span>{CATEGORY_LABELS[cat]}</span>
          </label>
        ))}
      </div>

      <SnackBar
        isVisible={showSnackbar}
        message={getSnackbarMessage()}
        onConfirm={handleConfirmAll}
      />
    </div>
  );
};

export default TextFiltering;
