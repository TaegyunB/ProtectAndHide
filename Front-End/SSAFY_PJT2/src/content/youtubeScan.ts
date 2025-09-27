// // src/content/collectors/youtubeThumbCollector.ts
// import { initImageCollector, type CollectorOptions } from '//baseCollector';

// // 유튜브 썸네일은 주로 i.ytimg.com / yt3.ggpht.com (채널 이미지 포함)
// const YT_CDN_OK = ['i.ytimg.com', 'yt3.ggpht.com'];

// // 유튜브 페이지에서 "썸네일로 보이는 IMG" 판별
// function isYouTubeThumb(img: HTMLImageElement) {
//   const src = img.currentSrc || img.src || '';
//   if (!src) return false;

//   try {
//     const u = new URL(src);
//     const hostOk = YT_CDN_OK.some((h) => u.host.includes(h));
//     if (!hostOk) return false;
//   } catch {
//     return false;
//   }

//   // Shorts/프로필만 잡히는 문제 대응:
//   // 1) 썸네일 사이즈(너비/높이) 기준 필터 (너무 작은건 제외)
//   const w = img.naturalWidth || img.width || 0;
//   const h = img.naturalHeight || img.height || 0;
//   if (w < 160 || h < 90) return false; // 썸네일 최소치

//   // 2) 유튜브가 썸네일에 자주 붙이는 컨테이너 클래스 힌트
//   //   (있으면 가산점, 없다고 제외하진 않음)
//   const parentStr = img.parentElement?.className || '';
//   const isLikelyThumb =
//     /ytCoreImageHost|ytd-thumbnail|ytd-rich-item-renderer|ytd-grid-video-renderer/i.test(
//       parentStr,
//     );

//   return isLikelyThumb || true; // 힌트 없더라도 CDN + size면 수집
// }

// export function initYouTubeThumbCollector() {
//   const opts: CollectorOptions = {
//     include: isYouTubeThumb,
//     // 필요시 mapItem에서 유튜브 전용 메타를 확장 가능
//     mapItem: (base) => base,
//   };
//   return initImageCollector(opts);
// }
