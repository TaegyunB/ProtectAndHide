import { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Cog6ToothIcon } from '@heroicons/react/24/outline';
import ToggleButton from '../../components/commons/ToggleButton';
import logoImage from '../../assets/icons/logo.png';

function Popup() {
  const [isOverallOn, setIsOverallOn] = useState(true);
  const [textCount] = useState(100);
  const [imageCount] = useState(50);

  // 설정 로드
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const result = await chrome.storage.sync.get(['settings']);
        const settings = result.settings || {};
        setIsOverallOn(settings.showIcon !== false);
      } catch (error) {
        console.error('설정 로드 실패:', error);
      }
    };
    loadSettings();
  }, []);

  const handleSettingsClick = () => chrome.runtime.openOptionsPage();

  const handleOverallToggle = async () => {
    const newState = !isOverallOn;
    setIsOverallOn(newState);

    // Chrome storage에 설정 저장
    try {
      const result = await chrome.storage.sync.get(['settings']);
      const settings = result.settings || {};
      settings.showIcon = newState;
      await chrome.storage.sync.set({ settings });
      console.log('전체 ON/OFF 설정 저장:', newState);
    } catch (error) {
      console.error('설정 저장 실패:', error);
    }
  };

  return (
    // 고정폭/고정높이 대신 w-full h-full
    <div className="w-full h-full bg-white p-4 flex flex-col relative">
      {/* 설정 버튼 */}
      <button
        onClick={handleSettingsClick}
        className="absolute top-2 right-4 p-1 z-10"
      >
        <Cog6ToothIcon className="w-6 h-6 text-gray-600" />
      </button>

      {/* 로고 */}
      <div className="flex justify-center items-center mb-2">
        <img src={logoImage} alt="로고" className="w-14 h-14" />
      </div>

      {/* 전체 ON/OFF */}
      <div className="flex items-center justify-center mb-2">
        <span className="text-lg font-medium text-my-black mr-3">
          전체 ON/OFF
        </span>
        <ToggleButton isOn={isOverallOn} onToggle={handleOverallToggle} />
      </div>

      {/* 통계 박스들 : 부모를 grid로 중앙정렬 */}
      <div className="flex-1 grid place-items-center">
        <div className="flex gap-4">
          <div className="w-32 bg-light-grey rounded-lg p-4 text-center">
            <div className="text-my-black text-base mb-1">텍스트</div>
            <div className="text-my-black text-sm">{textCount}자</div>
          </div>
          <div className="w-32 bg-light-grey rounded-lg p-4 text-center">
            <div className="text-my-black text-base mb-1">이미지</div>
            <div className="text-my-black text-sm">{imageCount}개</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Popup;

createRoot(document.getElementById('root')!).render(<Popup />);
