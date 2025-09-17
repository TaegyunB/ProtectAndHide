import React, { useState } from 'react';
import ToggleButton from '../../components/commons/ToggleButton';
import { theme } from '../../styles/theme';

const ImageFiltering: React.FC = () => {
  const [imageFilteringEnabled, setImageFilteringEnabled] = useState(true);
  const [originalViewEnabled, setOriginalViewEnabled] = useState(true);
  const [crimeEnabled, setCrimeEnabled] = useState(true);
  const [accidentEnabled, setAccidentEnabled] = useState(true);
  const [horrorEnabled, setHorrorEnabled] = useState(true);
  const [goreEnabled, setGoreEnabled] = useState(true);
  const [sexualEnabled, setSexualEnabled] = useState(true);

  return (
    <div>
      {/* 이미지 필터링 설정 */}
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
            <ToggleButton
              isOn={imageFilteringEnabled}
              onToggle={() => setImageFilteringEnabled(!imageFilteringEnabled)}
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
              필터링된 화면이 표시되며 클릭 시 원본을 확인할 수 있습니다.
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
            <span className={`text-xl text-${theme.myBlack} ml-2`}>범죄</span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={crimeEnabled}
                onToggle={() => setCrimeEnabled(!crimeEnabled)}
              />
            </div>
          </div>

          <div className="flex items-center py-4 px-8 border-b border-gray-200">
            <span className={`text-xl text-${theme.myBlack} ml-2`}>
              사건사고
            </span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={accidentEnabled}
                onToggle={() => setAccidentEnabled(!accidentEnabled)}
              />
            </div>
          </div>

          <div className="flex items-center py-4 px-8 border-b border-gray-200">
            <span className={`text-xl text-${theme.myBlack} ml-2`}>공포</span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={horrorEnabled}
                onToggle={() => setHorrorEnabled(!horrorEnabled)}
              />
            </div>
          </div>

          <div className="flex items-center py-4 px-8 border-b border-gray-200">
            <span className={`text-xl text-${theme.myBlack} ml-2`}>고어</span>
            <div className="ml-auto mr-2 flex items-center">
              <ToggleButton
                isOn={goreEnabled}
                onToggle={() => setGoreEnabled(!goreEnabled)}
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

export default ImageFiltering;
