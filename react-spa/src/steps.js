export const stepTexts = {
  ru: [
    "1. SPA загружается и вызывает keycloak.init.",
    "2. Пользователь нажимает «Войти» и уходит на страницу IdP (Keycloak).",
    "3. Пользователь вводит логин/пароль, браузер отправляет их в IdP (Keycloak); IdP проверяет и возвращает authorization code.",
    "4. SPA меняет code на токены (access + id) через back‑channel.",
    "5. SPA использует access token в запросе к /secure/user.",
    "6. Backend проверяет подпись и claims токена, затем возвращает ответ."
  ],
  en: [
    "1. SPA loads and calls keycloak.init.",
    "2. User clicks “Login” and is redirected to IdP (Keycloak).",
    "3. User enters creds and browser posts them to IdP (Keycloak); IdP validates and returns authorization code.",
    "4. SPA exchanges code for tokens (access + id) via back‑channel.",
    "5. SPA uses access token to call /secure/user.",
    "6. Backend validates token signature and claims, then returns data."
  ]
};
