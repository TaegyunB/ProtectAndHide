# =============================================================================
# AI 추론 서비스용 Dockerfile - Python 3.9 기반 FastAPI
# =============================================================================

# Python 3.11.13 slim 이미지 사용 (가벼우면서도 필수 패키지 포함)
FROM python:3.11.13-slim

# 작업 디렉토리 설정 (/app이 컨테이너 내 기본 경로)
WORKDIR /app

# 시스템 패키지 업데이트 및 필수 도구 설치
RUN apt-get update && apt-get install -y \
    curl \              # 헬스체크용 HTTP 클라이언트
    gcc \               # Python 패키지 컴파일용 C 컴파일러
    g++ \               # C++ 컴파일러 (일부 ML 라이브러리에서 필요)
    libc6-dev \         # C 라이브러리 개발 헤더
    libopenblas-dev \   # 수학 연산 최적화 라이브러리 (NumPy, SciPy 가속화)
    && rm -rf /var/lib/apt/lists/*  # 패키지 캐시 삭제로 이미지 크기 최적화

# Python 의존성 파일을 먼저 복사 (Docker 레이어 캐싱 최적화)
COPY requirements.txt .

# Python 패키지 설치 (캐시 없이 설치하여 이미지 크기 최적화)
RUN pip install --no-cache-dir -r requirements.txt

# 애플리케이션 소스코드 복사
COPY . .

# AI 모델 저장 디렉토리 생성
# /app/models은 컨테이너 내 모델 저장소
RUN mkdir -p /app/models

# 로그 저장 디렉토리 생성
RUN mkdir -p /app/logs

# 애플리케이션 실행 포트 노출
EXPOSE 8000

# 환경변수 기본값 설정
ENV AI_MODEL_PATH=/app/models \
    LOG_LEVEL=INFO \
    PYTHONPATH=/app \
    PYTHONUNBUFFERED=1    # Python 출력 버퍼링 비활성화 (로그 실시간 출력)

# 컨테이너 헬스체크 설정 (30초마다 /health 엔드포인트 확인)
HEALTHCHECK --interval=30s \
            --timeout=15s \
            --start-period=60s \
            --retries=3 \
            CMD curl -f http://localhost:8000/health || exit 1

# 애플리케이션 실행 명령어 (Uvicorn ASGI 서버로 FastAPI 실행)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
