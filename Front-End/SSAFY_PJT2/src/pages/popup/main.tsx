// import React from "react";
import { createRoot } from 'react-dom/client';
import { theme } from '../../styles/theme';

function Popup() {
  return (
    <div>
      <h1 className={`text-${theme.primary} text-3xl font-semibold`}>
        Hello World
      </h1>
      <button onClick={() => chrome.runtime.openOptionsPage()}>
        설정 열기
      </button>
    </div>
  );
}

export default Popup;

createRoot(document.getElementById('root')!).render(<Popup />);
