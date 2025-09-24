// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';
import path from 'path';

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  base: '',
  build: {
    outDir: 'dist',
    rollupOptions: {
      // ✅ TS 엔트리를 직접 지정해서 JS 산출물을 고정 이름으로 만든다
      input: {
        offscreen: path.resolve(__dirname, 'src/offscreen/offscreen.ts'),
        // 필요하면 다른 엔트리도 추가
        // background: path.resolve(__dirname, 'src/background.ts'),
        // content: path.resolve(__dirname, 'src/content/contentScript.ts'),
      },
      output: {
        // ✅ offscreen만 폴더/파일명을 고정한다
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'offscreen') return 'offscreen/offscreen.js';
          return 'assets/[name].js';
        },
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
    sourcemap: true,
  },
  server: {
    port: 5173,
    strictPort: true,
    host: 'localhost',
    hmr: { host: 'localhost', port: 5173 },
    cors: true,
  },
});
