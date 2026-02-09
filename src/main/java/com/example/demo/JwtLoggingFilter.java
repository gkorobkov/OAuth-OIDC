package com.example.demo;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

@Component
public class JwtLoggingFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtLoggingFilter.class);
    private static final ObjectMapper mapper = new ObjectMapper();

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String auth = request.getHeader("Authorization");
        if (auth != null && auth.startsWith("Bearer ")) {
            String token = auth.substring("Bearer ".length());
            logDecodedToken(token);
        }

        filterChain.doFilter(request, response);

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof JwtAuthenticationToken jwtAuth) {
            var jwt = jwtAuth.getToken();
            log.info("JWT verified: sub={}, iss={}, aud={}, exp={}, kid={}, roles={}",
                    jwt.getSubject(),
                    jwt.getIssuer(),
                    jwt.getAudience(),
                    jwt.getExpiresAt(),
                    jwt.getHeaders().get("kid"),
                    jwtAuth.getAuthorities());
        }
    }

    private void logDecodedToken(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length < 2) {
                log.warn("JWT format invalid (not enough parts)");
                return;
            }
            String headerJson = decodeBase64Url(parts[0]);
            String payloadJson = decodeBase64Url(parts[1]);
            Map<String, Object> header = mapper.readValue(headerJson, Map.class);
            Map<String, Object> payload = mapper.readValue(payloadJson, Map.class);

            log.info("JWT header (decoded): {}", header);
            log.info("JWT payload (decoded): {}", payload);
        } catch (Exception e) {
            log.warn("Failed to decode JWT for logging: {}", e.getMessage());
        }
    }

    private String decodeBase64Url(String value) {
        byte[] decoded = Base64.getUrlDecoder().decode(value);
        return new String(decoded, StandardCharsets.UTF_8);
    }
}
