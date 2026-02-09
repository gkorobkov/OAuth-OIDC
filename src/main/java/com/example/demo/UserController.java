package com.example.demo;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class UserController {

    @GetMapping("/public/hello")
    public String hello() {
        return "Hello! Это публичный эндпоинт.";
    }

    @GetMapping("/secure/user")
    public Map<String, Object> getUser(@AuthenticationPrincipal Jwt jwt) {
        return jwt.getClaims();
    }

    @PostMapping("/secure/data")
    public String createData() {
        return "Данные созданы! Только для авторизованных.";
    }
}
