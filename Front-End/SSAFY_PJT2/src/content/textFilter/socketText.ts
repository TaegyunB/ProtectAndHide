// src/content/textFilter/socketText.ts

import io from 'socket.io-client';
import { SOCKET_IO_BASE, SOCKET_IO_PATH } from '../../types/api';
import type { TextNodeInfo, TextFilterRequestInfo } from './type';

// x텍스트 필터링 전용 소켓 연결
const textSocket = io(SOCKET_IO_BASE, {
  path: SOCKET_IO_PATH,
  transports: ['websocket'],
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
});

textSocket.on('connect', () => {
  console.log('[CONTENT] Socket connected');

  // TODO: 은비 거랑 합쳐야 함
  textSocket.emit('user-settings', {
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
  });
});

textSocket.on('connect_error', (err: unknown) => {
  console.error('[CONTENT] Socket connection error:', err);
});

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

  console.log('Sending text nodes to server:', reqData);

  textSocket.emit('text-analysis', reqData);
}
