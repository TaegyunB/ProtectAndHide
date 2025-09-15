#!/bin/bash
set -e

DEPLOY_PATH="/home/ubuntu/app"
COMPOSE_FILE="Infra/docker-compose.main.yaml"

echo "Starting deployment process..."

# 환경변수 로드
if [ -f .env ]; then
    export $(cat .env | xargs)
fi

# Docker Compose로 서비스 시작
docker-compose -f $COMPOSE_FILE up -d

echo "Deployment completed!"