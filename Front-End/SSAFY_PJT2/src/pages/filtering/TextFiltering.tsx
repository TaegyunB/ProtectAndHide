import React, { useState } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';
import { theme } from '../../styles/theme';

const TextFiltering: React.FC = () => {
  const [textFilteringEnabled, setTextFilteringEnabled] = useState(true);
  const [originalViewEnabled, setOriginalViewEnabled] = useState(true);
  const [swearingEnabled, setSwearingEnabled] = useState(true);
  const [politicsEnabled, setPoliticsEnabled] = useState(true);
  const [adsEnabled, setAdsEnabled] = useState(true);
  const [sexualEnabled, setSexualEnabled] = useState(true);

  return (
    <div>
      {/* 텍스트 필터링 설정 */}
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
            <ToggleButton
              isOn={textFilteringEnabled}
              onToggle={() => setTextFilteringEnabled(!textFilteringEnabled)}
            />
          </div>
        </div>
      </div>

      {/* 클릭 시 원본 보기 */}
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
            <ToggleButton
              isOn={originalViewEnabled}
              onToggle={() => setOriginalViewEnabled(!originalViewEnabled)}
            />
          </div>
        </div>
      </div>

      {/* 필터링 설정 */}
      <div className="mb-4">
        <div className="mb-4">
          <h3 className={`text-xl font-semibold text-${theme.myBlack}`}>
            필터링 설정
          </h3>
          <p className={`text-sm text-${theme.myGrey}`}>
            AI 기반 필터링을 통해 사용자가 원하지 않는 주제가 표시되지 않습니다.
          </p>
        </div>

        <div className={`rounded-3xl bg-${theme.myBoxGrey} overflow-hidden`}>
          <div className="flex items-center py-4 px-8 border-b border-gray-200">
            <span className={`text-xl text-${theme.myBlack} ml-2`}>
              욕설·비난
            </span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={swearingEnabled}
                onToggle={() => setSwearingEnabled(!swearingEnabled)}
              />
            </div>
          </div>

          <div className="flex items-center py-4 px-8 border-b border-gray-200">
            <span className={`text-xl text-${theme.myBlack} ml-2`}>정치</span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={politicsEnabled}
                onToggle={() => setPoliticsEnabled(!politicsEnabled)}
              />
            </div>
          </div>

          <div className="flex items-center py-4 px-8 border-b border-gray-200">
            <span className={`text-xl text-${theme.myBlack} ml-2`}>
              광고·봇
            </span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={adsEnabled}
                onToggle={() => setAdsEnabled(!adsEnabled)}
              />
            </div>
          </div>

          <div className="flex items-center py-4 px-8">
            <span className={`text-xl text-${theme.myBlack} ml-2`}>
              성적 컨텐츠
            </span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={sexualEnabled}
                onToggle={() => setSexualEnabled(!sexualEnabled)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TextFiltering;
