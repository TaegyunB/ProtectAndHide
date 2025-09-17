#!/bin/bash
# =============================================================================
# Jenkins 독립 실행 스크립트 (재실행용)
# =============================================================================

set -e

echo "🔧 Jenkins 컨테이너 설정 중..."

# 정확한 네트워크 이름 확인
NETWORK_NAME="app_main-network"

# Docker 네트워크 존재 확인
if ! docker network ls | grep -q $NETWORK_NAME; then
    echo "📡 네트워크 생성: $NETWORK_NAME"
    docker network create $NETWORK_NAME
fi

# 기존 Jenkins 컨테이너 정리
echo "🔄 기존 Jenkins 정리 중..."
docker stop main-jenkins 2>/dev/null || true
docker rm main-jenkins 2>/dev/null || true

# Jenkins 컨테이너 실행
echo "🚀 Jenkins 컨테이너 실행 중..."
docker run -d \
  --name main-jenkins \
  --network $NETWORK_NAME \
  -p 9090:8080 \
  -p 50000:50000 \
  -e TZ=Asia/Seoul \
  -e JAVA_OPTS="-Duser.timezone=Asia/Seoul -Xmx1G -Xms512m" \
  -e JENKINS_OPTS="--httpPort=8080" \
  -v /home/ubuntu/cicd/jenkins-data:/var/jenkins_home \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v /home/ubuntu/ssh-keys:/var/jenkins_home/.ssh:ro \
  -v /home/ubuntu/app:/var/jenkins_home/workspace \
  --user root \
  --restart unless-stopped \
  jenkins/jenkins:lts

# Docker CLI 및 Compose 설치 대기
echo "⏳ Jenkins 컨테이너 시작 대기 중...(30초 걸립니다)"
sleep 30

# Docker CLI 설치
echo "🔧 Docker CLI 설치 중..."
docker exec -u root main-jenkins bash -c '
  # 패키지 업데이트
  apt-get update
  
  # Docker CLI 설치
  curl -fsSL https://get.docker.com -o get-docker.sh
  sh get-docker.sh
  
  # Docker Compose 설치
  curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
  chmod +x /usr/local/bin/docker-compose
  
  # Jenkins 사용자를 docker 그룹에 추가
  usermod -aG docker jenkins
  
  # 설치 확인
  docker --version
  docker-compose --version
  
  echo "✅ Docker CLI 및 Compose 설치 완료"
'

# 완료 메시지
echo ""
echo "🎉 Jenkins 실행 완료!"
echo "📌 접속 URL: http://$(curl -s ifconfig.me):9090"
echo "📌 네트워크: $NETWORK_NAME"
echo ""
echo "Jenkins 로그 확인:"
echo "docker logs main-jenkins"
