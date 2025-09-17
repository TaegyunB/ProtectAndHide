# =============================================================================
# 크롬 익스텐션 빌드용 Dockerfile - Node.js 기반 React/TypeScript
# =============================================================================

# Node.js 20 Alpine 이미지 사용 (Vite 요구사항 충족)
FROM node:20.18-alpine AS builder

# 캐시 무효화를 위한 더미 라인 (build-20250917-2154)
RUN echo "Force cache invalidation: build-20250917-2154"

# 빌드 작업 디렉토리 설정
WORKDIR /app

# Git 설치 (일부 npm 패키지에서 필요할 수 있음)
RUN apk add --no-cache git

# package.json과 package-lock.json 먼저 복사 (Docker 레이어 캐싱 최적화)
COPY package*.json ./

# npm 의존성 설치 (개발 의존성 포함, 빌드에 필요)
RUN npm ci --include=dev

# 소스코드 복사
COPY . .

# TypeScript 컴파일 및 Vite 빌드 실행 (익스텐션용 최적화)
RUN npm run build

# =============================================================================
# Stage 2: 익스텐션 패키징 및 배포 준비
# =============================================================================

# Nginx Alpine 이미지 사용 (정적 파일 서빙 + 다운로드 서버)
FROM nginx:alpine

# 빌드된 익스텐션 파일들을 nginx 웹 디렉토리로 복사
COPY --from=builder /app/dist /var/www/html/extension

# 익스텐션 매니페스트 파일 검증 및 권한 설정
# 빌드 결과물 확인용
RUN chmod -R 755 /var/www/html/extension && \
    ls -la /var/www/html/extension/

# 기본 nginx 설정으로 인라인 설정 생성
RUN echo 'events{worker_connections 1024;}http{include /etc/nginx/mime.types;default_type application/octet-stream;server{listen 80;location /{root /var/www/html;try_files $uri $uri/ =404;}}}' > /etc/nginx/nginx.conf

# 익스텐션 ZIP 파일 생성 스크립트 복사
COPY create-extension-zip.sh /usr/local/bin/

# 스크립트 실행 권한 부여 및 ZIP 패키지 생성
RUN chmod +x /usr/local/bin/create-extension-zip.sh && \
    apk add --no-cache zip && \
    /usr/local/bin/create-extension-zip.sh

# HTTP 포트 노출 (개발자가 익스텐션 다운로드할 수 있도록)
EXPOSE 80

# 환경변수 설정
ENV NGINX_HOST=0.0.0.0 \
    NGINX_PORT=80

# 헬스체크 설정 (익스텐션 다운로드 페이지 접근 확인)
HEALTHCHECK --interval=30s \
            --timeout=5s \
            --start-period=10s \
            --retries=3 \
            CMD curl -f http://localhost/ || exit 1

# Nginx 실행 (포그라운드 모드)
CMD ["nginx", "-g", "daemon off;"]
