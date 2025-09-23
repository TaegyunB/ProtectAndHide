# =============================================================================
# AI Text Service용 Dockerfile - 멀티스테이지 빌드
# =============================================================================

# Stage 1: 빌드 환경
FROM python:3.11-slim AS builder

# 빌드용 작업 디렉토리 설정
WORKDIR /workspace

# 시스템 패키지 업데이트 및 빌드 도구 설치
RUN apt-get update && apt-get install -y \
    gcc \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Python 의존성 파일 복사
COPY requirements.txt .

# pip 업그레이드 및 의존성 설치 (wheel 생성)
RUN pip install --upgrade pip && \
    pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt

# =============================================================================
# Stage 2: 런타임 환경
# =============================================================================

FROM python:3.11-slim

# 한국 시간대 설정을 위한 패키지 설치
RUN apt-get update && apt-get install -y \
    tzdata \
    curl \
    && cp /usr/share/zoneinfo/Asia/Seoul /etc/localtime \
    && echo "Asia/Seoul" > /etc/timezone \
    && apt-get remove -y tzdata \
    && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/*

# 보안을 위한 전용 사용자 생성
RUN groupadd -r aitext && useradd -r -g aitext aitext

# 애플리케이션 작업 디렉토리 설정
WORKDIR /app

# 빌드 스테이지에서 생성된 wheel 파일들과 requirements.txt 복사
COPY --from=builder /wheels /wheels
COPY requirements.txt .

# wheel 파일들로부터 의존성 설치
RUN pip install --no-cache-dir --find-links /wheels -r requirements.txt && \
    rm -rf /wheels

# 애플리케이션 소스코드 복사
COPY . .

# 모델 파일이 올바르게 복사되었는지 확인
RUN ls -la /app/models/final_multilabel_model/ || echo "모델 파일 복사 실패"

# aitext 사용자에게 디렉토리 권한 부여
RUN chown -R aitext:aitext /app

# aitext 사용자로 전환
USER aitext

# FastAPI 애플리케이션 포트 노출
EXPOSE 8000

# Python 최적화 환경변수 설정
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONPATH="/app" \
    WORKERS=1 \
    HOST=0.0.0.0 \
    PORT=8000 \
    LOG_LEVEL=info

# 컨테이너 헬스체크 설정
HEALTHCHECK --interval=30s \
            --timeout=10s \
            --start-period=60s \
            --retries=3 \
            CMD curl -f http://localhost:8000/health || exit 1

# Uvicorn으로 FastAPI 애플리케이션 실행
CMD ["sh", "-c", "uvicorn app.main:app --host $HOST --port $PORT --workers $WORKERS --log-level $LOG_LEVEL"]