# 멀티스테이지 빌드 - Stage 1: 빌드 환경
# =============================================================================
FROM gradle:8.9-jdk21-alpine AS builder # Gradle 8.9 + JDK 21 Alpine 기반 빌드 이미지

WORKDIR /workspace # 작업 디렉토리 설정

# 소스코드를 gradle 사용자 권한으로 복사 (보안)
COPY --chown=gradle:gradle . .

# Gradle 빌드 실행 (테스트 제외하여 빌드 시간 단축)
RUN gradle --no-daemon bootJar -x test # --no-daemon: 메모리 효율성, -x test: 테스트 스킵

# =============================================================================
# 멀티스테이지 빌드 - Stage 2: 런타임 환경  
# =============================================================================
FROM eclipse-temurin:21-jre-alpine # OpenJDK 21 JRE Alpine 기반 런타임 이미지 (Eclipse Temurin 권장)

# 한국 시간대 설정 (로그 및 스케줄링 정확성을 위해 필수)
RUN apk add --no-cache tzdata curl \ # tzdata: 시간대 설정, curl: 헬스체크용
  && cp /usr/share/zoneinfo/Asia/Seoul /etc/localtime \ # 시스템 시간을 한국 시간으로 설정
  && echo "Asia/Seoul" > /etc/timezone \ # 시간대 파일 생성
  && apk del tzdata # 설치 후 tzdata 패키지 삭제로 이미지 크기 최적화

# 보안을 위한 전용 사용자 생성 (root 사용 방지)
RUN addgroup -S spring && adduser -S spring -G spring # spring 그룹과 사용자 생성
USER spring:spring # 이후 모든 명령어를 spring 사용자로 실행

# 애플리케이션 작업 디렉토리
WORKDIR /app

# 빌드 스테이지에서 생성된 JAR 파일과 설정 파일들 복사
# 빌드된 Spring Boot JAR 파일
COPY --from=builder /workspace/build/libs/*.jar app.jar
# 환경별 설정 파일들
COPY --from=builder /workspace/src/main/resources/application-*.yml ./

# docker-compose.main.yaml과 일치하도록 포트 설정
# Spring Boot 애플리케이션 포트 (docker-compose의 8081과 일치)
EXPOSE 8081

# JVM 최적화 설정 (컨테이너 환경에 최적화)
 # 75%: 컨테이너 메모리의 75% 사용, G1GC: 낮은 지연시간 GC, 보안 엔트로피 설정
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75.0 \
               -XX:+UseG1GC \
               -XX:MaxGCPauseMillis=200 \
               -Djava.security.egd=file:/dev/./urandom \
               -Dspring.profiles.active=production"

# 컨테이너 헬스체크 설정 (Docker 내장 기능)
HEALTHCHECK --interval=30s \      # 30초마다 체크
            --timeout=10s \       # 10초 타임아웃
            --start-period=60s \  # 시작 후 60초 대기
            --retries=3 \         # 3번 실패시 unhealthy
            CMD curl -f http://localhost:8081/actuator/health || exit 1 # Spring Boot Actuator 헬스체크

# 애플리케이션 실행 명령어
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar /app/app.jar"] # JAVA_OPTS 환경변수를 적용하여 JAR 실행