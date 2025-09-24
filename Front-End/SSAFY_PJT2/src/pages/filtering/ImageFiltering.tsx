import React, { useEffect, useState, useCallback } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';
import SnackBar from '../../components/commons/SnackBar';
import { useToggleChanges } from '../../hooks/useToggleChanges';
import { theme } from '../../styles/theme';
import {
  getSettings,
  initSettings,
  type ImageFilterSettings,
  type ImageFilterCategory,
  ALL_IMAGE_CATEGORIES,
} from '../../utils/settings';
import { commitSettingsUpdate } from '../../utils/commitSettings';

const IMG_DEFAULTS: ImageFilterSettings = {
  enabled: true,
  originalViewEnabled: true,
  categories: [...ALL_IMAGE_CATEGORIES],
};

const CATEGORY_LABELS: Record<ImageFilterCategory, string> = {
  CRIME: '범죄',
  ACCIDENT: '사건사고',
  HORROR: '공포',
  GORE: '고어',
  SEXUAL: '성적 컨텐츠',
};

const ImageFiltering: React.FC = () => {
  const [loading, setLoading] = useState(true);

  // UI state
  const [enabled, setEnabled] = useState<boolean>(IMG_DEFAULTS.enabled);
  const [originalViewEnabled, setOriginalViewEnabled] = useState<boolean>(IMG_DEFAULTS.originalViewEnabled);
  const [categories, setCategories] = useState<ImageFilterCategory[]>(IMG_DEFAULTS.categories);

  // 원본(ACK 성공 시에만 갱신)
  const [origEnabled, setOrigEnabled] = useState<boolean>(IMG_DEFAULTS.enabled);
  const [origOriginalViewEnabled, setOrigOriginalViewEnabled] = useState<boolean>(IMG_DEFAULTS.originalViewEnabled);
  const [origCategories, setOrigCategories] = useState<ImageFilterCategory[]>(IMG_DEFAULTS.categories);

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
      const loaded: ImageFilterSettings = {
        ...IMG_DEFAULTS,
        ...(s.filterImage ?? {}),
        categories:
          s.filterImage?.enabled === false
            ? []
            : (s.filterImage?.categories ?? IMG_DEFAULTS.categories),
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
        if (s?.filterImage) {
          const img: ImageFilterSettings = {
            ...IMG_DEFAULTS,
            ...s.filterImage,
            categories:
              s.filterImage.enabled === false
                ? []
                : (s.filterImage.categories ?? []),
          };
          setEnabled(img.enabled);
          setOriginalViewEnabled(img.originalViewEnabled);
          setCategories(img.categories);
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
    addPendingChange('image.enabled', next, origEnabled, () => Promise.resolve());
    if (!next) {
      setCategories([]);
    } else if (categories.length === 0) {
      setCategories([...ALL_IMAGE_CATEGORIES]);
    }
  }, [enabled, origEnabled, categories, addPendingChange]);

  const onToggleOriginalView = useCallback(() => {
    const next = !originalViewEnabled;
    setOriginalViewEnabled(next);
    addPendingChange('image.originalViewEnabled', next, origOriginalViewEnabled, () => Promise.resolve());
  }, [originalViewEnabled, origOriginalViewEnabled, addPendingChange]);

  const onToggleCategory = useCallback((cat: ImageFilterCategory) => {
    let nextCats: ImageFilterCategory[];
    if (categories.includes(cat)) {
      nextCats = categories.filter((c) => c !== cat);
    } else {
      nextCats = [...categories, cat];
    }
    setCategories(nextCats);

    const wasOn = origCategories.includes(cat);
    addPendingChange(`image.category.${cat}`, nextCats.includes(cat), wasOn, () => Promise.resolve());
  }, [categories, origCategories, addPendingChange]);

  // --- 확인: 한 번에 소켓 커밋 ---
  const onConfirm = useCallback(async () => {
    const patch = {
      filterImage: {
        enabled,
        originalViewEnabled,
        categories: enabled ? categories : [],
      },
    };

    console.log('[OPTIONS][IMG] commit start', patch);
    const res = await commitSettingsUpdate(patch);
    if (res.ok) {
      console.log('[OPTIONS][IMG] commit OK', res.server);
      setOrigEnabled(enabled);
      setOrigOriginalViewEnabled(originalViewEnabled);
      setOrigCategories(enabled ? categories : []);
      confirmChanges();
    } else {
      console.error('[OPTIONS][IMG] commit FAIL', res.error || res.server);
      setEnabled(origEnabled);
      setOriginalViewEnabled(origOriginalViewEnabled);
      setCategories(origCategories);
      confirmChanges();
    }
  }, [enabled, originalViewEnabled, categories, origEnabled, origOriginalViewEnabled, origCategories, confirmChanges]);

  if (loading) return <div>불러오는 중…</div>;

  return (
    <div>
      {/* 이미지 필터링 전체 */}
      <div className={`p-4 rounded-3xl bg-${theme.myBoxGrey} mb-4`}>
        <div className="flex items-center justify-between">
          <div className="ml-4">
            <h3 className={`text-lg font-semibold text-${theme.myBlack} mb-1`}>
              이미지 필터링 설정
            </h3>
            <p className={`text-sm text-${theme.myGrey}`}>
              AI 기반 이미지 필터링 기능이 적용됩니다.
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
              필터링된 화면이 표시되며 클릭 시 원본을 확인할 수 있습니다.
            </p>
          </div>
          <div className="mr-8">
            <ToggleButton isOn={originalViewEnabled} onToggle={onToggleOriginalView} />
          </div>
        </div>
      </div>

      {/* 개별 카테고리 */}
      <div className={`rounded-3xl bg-${theme.myBoxGrey} overflow-hidden`}>
        {ALL_IMAGE_CATEGORIES.map((cat, idx, arr) => (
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

export default ImageFiltering;
