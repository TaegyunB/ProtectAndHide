// src/content/textFilter/socketText.ts

import io from 'socket.io-client';
import { SOCKET_IO_BASE, SOCKET_IO_PATH } from '../../types/api';
import type {
  TextNodeInfo,
  TextFilterRequestInfo,
  TextAnalysisResponse,
} from './type';
import { removeAllBlur } from './blurFilteredTexts';

// 텍스트 필터링 전용 소켓 연결
const textSocket = io(SOCKET_IO_BASE, {
  path: SOCKET_IO_PATH,
  transports: ['websocket'],
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
});

// 소켓 연결 이벤트
textSocket.on('connect', () => {
  console.log('[CONTENT] Socket connected');
  sendUserSettings();
});

// 소켓 에러 이벤트
textSocket.on('connect_error', (err: unknown) => {
  console.error('[CONTENT] Socket connection error:', err);
});

// 소켓 해제 이벤트
textSocket.on('disconnect', (reason: string) => {
  console.warn('[CONTENT] Socket disconnected:', reason);
});

// 사용자 설정 전송 함수
function sendUserSettings() {
  const userSettings = {
    type: 'settingsDoc',
    settings: {
      serviceEnabled: true,
      showIcon: true,
      filteringEnabled: true,
      filterImage: {
        enabled: true,
        originalViewEnabled: true,
        categories: ['CRIME', 'HORROR'],
      },
      filterText: {
        enabled: true,
        originalViewEnabled: true,
        categories: ['POLITICS'],
      },
    },
    __meta: {
      updatedAt: new Date().toISOString(),
    },
  };

  console.log('[CONTENT] Sending user settings:', userSettings);

  textSocket.emit('user-settings', userSettings, (response: unknown) => {
    console.log('[CONTENT] User settings response:', response);
  });
}

// 텍스트 노드를 서버로 전송하는 함수
export function sendTextNodesToServer(textNodes: TextNodeInfo[]) {
  const reqData: TextFilterRequestInfo[] = [];

  textNodes.forEach((node) => {
    const pageUrl = window.location.href;
    const meta = {
      elementId: '',
      tagName: 'span' as const,
    };

    reqData.push({
      elementId: node.id,
      content: node.content,
      pageUrl: pageUrl,
      elementMetadata: meta,
    });
  });

  console.log('[CONTENT] Sending text nodes to server:', reqData);

  textSocket.emit(
    'text-analysis',
    reqData,
    (response: TextAnalysisResponse) => {
      console.log('[CONTENT] Text analysis response:', response);

      removeAllBlur(response);
    },
  );
}

// 사용자 설정 전송 함수를 외부에서도 사용할 수 있도록 export
export { sendUserSettings };
