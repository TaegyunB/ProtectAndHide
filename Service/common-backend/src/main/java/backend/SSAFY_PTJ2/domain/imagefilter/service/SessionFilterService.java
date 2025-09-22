package backend.SSAFY_PTJ2.domain.imagefilter.service;

import backend.SSAFY_PTJ2.domain.imagefilter.Labels;
import backend.SSAFY_PTJ2.domain.imagefilter.dto.UserFilterSettings;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class SessionFilterService {

    private final RedisTemplate<String, Object> redisTemplate;

    @Value("${filter.use-redis:true}")
    private boolean useRedis;

    @Value("${filter.session-ttl-hours:24}")
    private long sessionTtlHours;

    // Redis 비활성화 시 사용
    private final Map<String, UserFilterSettings> localCache = new ConcurrentHashMap<>();

    // 키 구분 접두사
    private static final String KEY_PREFIX = "filter:session:";

    public void saveFilterSettings(String sessionId, Set<Labels> enabledFilters) {
        UserFilterSettings settings = new UserFilterSettings(sessionId, enabledFilters);

        if (useRedis) {
            try {
                String key = KEY_PREFIX + sessionId;
                redisTemplate.opsForValue().set(key, settings, sessionTtlHours, TimeUnit.HOURS);
                log.info("[Redis] Saved filter for session {}: {}", sessionId, enabledFilters);
            } catch (Exception e) {
                log.error("[Redis] Failed, using local cache", e);
                localCache.put(sessionId, settings);
            }
        } else {
            localCache.put(sessionId, settings);
            log.info("[Local] Saved filter for session {}: {}", sessionId, enabledFilters);
        }
    }

    public UserFilterSettings getFilterSettings(String sessionId) {
        if (useRedis) {
            try {
                String key = KEY_PREFIX + sessionId;
                Object value = redisTemplate.opsForValue().get(key);

                if (value instanceof UserFilterSettings) {
                    return (UserFilterSettings) value;
                }
            } catch (Exception e) {
                log.error("[Redis] Failed to get, using local", e);
            }
        }
        return localCache.getOrDefault(sessionId, new UserFilterSettings(sessionId, Set.of()));
    }

    public void deleteFilterSettings(String sessionId) {
        if (useRedis) {
            try {
                redisTemplate.delete(KEY_PREFIX + sessionId);
                log.info("[Redis] Deleted filter for session {}", sessionId);
            } catch (Exception e) {
                log.error("[Redis] Failed to delete", e);
            }
        }
        localCache.remove(sessionId);
    }
}