#!/bin/bash

COMPOSE_FILE="Infra/docker-compose.main.yaml"

echo "Performing health checks..."

# 모든 서비스가 running 상태인지 확인
SERVICES="nginx spring-app mysql redis jenkins ai-service-backup"

for service in $SERVICES; do
    echo "Checking $service..."
    
    if docker-compose -f $COMPOSE_FILE ps $service | grep -q "Up"; then
        echo "✅ $service is running"
    else
        echo "❌ $service is not running"
        exit 1
    fi
done

# 헬스체크 엔드포인트 확인
echo "Checking application endpoints..."

# Spring Boot health check
if curl -f http://localhost:8081/actuator/health > /dev/null 2>&1; then
    echo "✅ Spring Boot health check passed"
else
    echo "❌ Spring Boot health check failed"
    exit 1
fi

# AI service health check
if curl -f http://localhost:8001/health > /dev/null 2>&1; then
    echo "✅ AI service health check passed"
else
    echo "❌ AI service health check failed"
    exit 1
fi

echo "All health checks passed! 🎉"