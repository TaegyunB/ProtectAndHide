#!/bin/bash
# =============================================================================
# 메인 EC2 최초 설정 및 Jenkins 실행 스크립트
# =============================================================================

set -e

echo "🚀 메인 EC2 최초 설정 시작..."

# 1. 필수 디렉토리 생성
echo "📁 디렉토리 구조 생성 중..."
mkdir -p /home/ubuntu/app/{models,logs/{fastapi,nginx},extension-downloads,data}
sudo chown -R ubuntu:ubuntu /home/ubuntu/app
chmod -R 755 /home/ubuntu/app

# 2. Docker 네트워크 생성 (정확한 이름으로)
echo "🌐 Docker 네트워크 생성 중..."
NETWORK_NAME="app_main-network"  # docker-compose가 생성할 실제 네트워크 이름
docker network create $NETWORK_NAME 2>/dev/null || echo "네트워크 이미 존재함: $NETWORK_NAME"

# 3. Jenkins 독립 실행
echo "🔧 Jenkins 컨테이너 실행 중..."
chmod +x /home/ubuntu/app/scripts/jenkins-standalone.sh
/home/ubuntu/app/scripts/jenkins-standalone.sh

# 4. 설정 완료 안내
echo ""
echo "🎉 설정 완료!"
echo "📌 Jenkins 접속: http://$(curl -s ifconfig.me):9090"
echo "📌 네트워크: $NETWORK_NAME"
echo ""
echo "다음 단계:"
echo "1. Jenkins 웹 UI에서 초기 설정 완료"
echo "2. Credentials 설정"
echo "3. Pipeline Job 생성"
echo "4. Build Now 실행"
