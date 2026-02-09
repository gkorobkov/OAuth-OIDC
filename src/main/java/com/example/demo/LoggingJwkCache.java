package com.example.demo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.Cache;
import org.springframework.cache.concurrent.ConcurrentMapCache;

import java.util.concurrent.Callable;

public class LoggingJwkCache implements Cache {

    private static final Logger log = LoggerFactory.getLogger(LoggingJwkCache.class);

    private final String jwkSetUri;
    private final Cache delegate;

    public LoggingJwkCache(String jwkSetUri) {
        this.jwkSetUri = jwkSetUri;
        this.delegate = new ConcurrentMapCache("jwk-set-cache");
    }

    @Override
    public String getName() {
        return delegate.getName();
    }

    @Override
    public Object getNativeCache() {
        return delegate.getNativeCache();
    }

    @Override
    public ValueWrapper get(Object key) {
        ValueWrapper value = delegate.get(key);
        if (value == null) {
            log.info("JWK cache miss. Will fetch from: {}", jwkSetUri);
        } else {
            log.info("JWK cache hit. Using cached keys from: {}", jwkSetUri);
        }
        return value;
    }

    @Override
    public <T> T get(Object key, Class<T> type) {
        T value = delegate.get(key, type);
        if (value == null) {
            log.info("JWK cache miss. Will fetch from: {}", jwkSetUri);
        } else {
            log.info("JWK cache hit. Using cached keys from: {}", jwkSetUri);
        }
        return value;
    }

    @Override
    public <T> T get(Object key, Callable<T> valueLoader) {
        return delegate.get(key, valueLoader);
    }

    @Override
    public void put(Object key, Object value) {
        delegate.put(key, value);
        log.info("JWK fetched and cached from: {}", jwkSetUri);
    }

    @Override
    public void evict(Object key) {
        delegate.evict(key);
    }

    @Override
    public void clear() {
        delegate.clear();
    }
}
