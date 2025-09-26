// src/types/interfaces/api.ts

export const API_BASE_URL: string =
  import.meta.env?.VITE_API_BASE_URL?.replace(/\/+$/, '') ||
  'https://j13a207.p.ssafy.io';

export const SOCKET_IO_BASE: string =
  import.meta.env?.VITE_SOCKET_IO_BASE?.replace(/\/+$/, '') ||
  'https://j13a207.p.ssafy.io';

export const SOCKET_IO_PATH: string =
  import.meta.env?.VITE_SOCKET_IO_PATH || '/socket.io';

// API 응답 타입 정의
export interface ApiResponse<T = unknown> {
  isSuccess: true;
  code: string;
  message: string;
  result: T;
}

// API 에러 응답 타입 정의
export interface ApiErrorResponse {
  isSuccess: false; // false가 들어오면 자동으로 ApiErrorResponse 타입으로 인식
  code: string;
  message: string;
  result?: null;
}

// 토큰 발급 응답 타입
export interface TokenResponse {
  accessToken: string;
  refreshToken?: string;
}

export interface UseApiReturn<T> {
  data: T | null; // result 부분 (주로 사용)
  response: ApiResponse<T> | null; // 전체 응답 (code, message 확인용)
  loading: boolean; // 로딩 상태 (UI 표시용)
  error: string | null; // 에러 메시지 (에러 표시용)
}

// 배포 서버 우선, 로컬 fallback URLs
export const PROD_WS_URL = 'wss://j13a207.p.ssafy.io/ws';
export const LOCAL_WS_URL = 'ws://127.0.0.1:9092/ws';

// Socket.IO URL (배포 서버 우선)
export const socketIOUrl = SOCKET_IO_BASE;

// 로컬 fallback URLs
export const LOCAL_API_BASE_URL = 'http://127.0.0.1:8000';
export const LOCAL_SOCKET_IO_BASE = 'http://127.0.0.1:9092';