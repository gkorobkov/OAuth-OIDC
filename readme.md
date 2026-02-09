
# Проект OAuth2 и OIDC.

## Введение

В этом проекте мы создаем несколько сервисов: фронтенд, бэкенд и Identity Provider (Keycloak), чтобы получить практический опыт работы с протоколами OAuth2 и OIDC (OpenID Connect). 

### OAuth2

OAuth2 — протокол авторизации, который позволяет сторонним приложениям получать ограниченный доступ к ресурсам пользователя без передачи его пароля. Основные роли:

* **Resource Owner** — пользователь.
* **Client** — приложение, которое запрашивает доступ.
* **Authorization Server** — сервер, выдающий токены доступа (Access Token).
* **Resource Server** — API, к которому клиент получает доступ.

Основные потоки (grant types):

* Authorization Code — для серверных приложений и SPA.
* Client Credentials — для сервисов без пользователя.
* Password (deprecated) — напрямую передает пароль пользователя.
* Implicit (для SPA, устаревающий).

### OpenID Connect (OIDC)

OIDC расширяет OAuth2 для аутентификации. Основные концепции:

* **ID Token** — JWT с информацией о пользователе.
* **UserInfo Endpoint** — API для получения данных профиля.
* Использует те же потоки OAuth2, чаще всего Authorization Code + PKCE для SPA.

### Практические понятия

* **Access Token** — токен, дающий доступ к API.
* **Refresh Token** — токен для обновления access token.
* **Scopes** — права доступа, которые запрашивает клиент.
* **Claims** — информация о пользователе внутри ID Token.
* **Session Management** — управление сессиями и logout.

## Примерная архитектура проекта

```
[React Frontend SPA/SSR] <---> [Backend API (Java/Spring Boot)] <---> [Keycloak (Identity Provider)]
```

* Frontend: React.
* Backend: Java + Spring Boot, обеспечивает защищённые API.
* Keycloak: выдаёт токены OAuth2/OIDC, управляет пользователями и клиентами.

# Реализация:

## План проекта (пошагово)

### Шаг 1: Подготовка окружения

* Установить Docker.
* Создать сеть oauth2-network для всех сервисов.

#### Шаг 1.2: Подготовка сети Docker

Для того чтобы наши сервисы (Keycloak, API, Frontend) могли общаться друг с другом по именам контейнеров, нам нужно создать общую сеть.

1. **Команда**:
```cmd
   docker network create oauth2-network
```
2. **Ожидание**: Docker выведет длинный ID созданной сети. Это подтверждает, что изолированная сеть `oauth2-network` готова к использованию.

---

### Шаг 2: Запуск Keycloak в Docker

* Поднять Keycloak с дефолтными админ-учетками.
* Настроить Realm, Client и тестового пользователя.
* Проверить доступ через браузер и curl.

#### Теперь поднимем **Identity Provider**.
 Мы будем использовать режим `start-dev` для упрощения настройки.

1. **docker-compose.yaml**:

```yaml
version: '3.8'

services:
  keycloak:
    image: quay.io/keycloak/keycloak:25.0.2
    container_name: keycloak
    ports:
      - "8080:8080"
    volumes:
      - ./data:/opt/keycloak/data
    environment:
      - KEYCLOAK_ADMIN=admin
      - KEYCLOAK_ADMIN_PASSWORD=admin
    command: start-dev
    networks:
      - oauth2-network
    restart: unless-stopped

networks:
  oauth2-network:
    driver: bridge
```
Создайте папку `./data`

Запустите 
```bash
docker-compose up -d 
```

2. **Ожидание**: Docker скачает образ (если его нет) и выведет ID контейнера. Через 10-20 секунд сервер станет доступен.

3. **Проверка**: Откройте в браузере [http://localhost:8080](http://localhost:8080). Вы должны увидеть приветственную страницу Keycloak. Нажмите **Administration Console** и войдите с логином `admin` и паролем `admin`.

* Проверить доступ через браузер и curl.

```bash
curl -X POST \
  http://localhost:8080/realms/master/protocol/openid-connect/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "client_id=admin-cli" \
  -d "username=admin" \
  -d "password=admin" \
  -d "grant_type=password"

curl -X POST http://localhost:8080/realms/master/protocol/openid-connect/token  -H "Content-Type: application/x-www-form-urlencoded"  -d "client_id=admin-cli"  -d "username=admin"  -d "password=admin"  -d "grant_type=password"

```

### Шаг 2.1: Настройка Realm и Client внутри Keycloak

Зайдите в консоль http://localhost:8080 (admin/admin).

А) Создание Realm (Область)
- В левом верхнем углу нажмите на стрелочку рядом с Master.
- Нажмите Create Realm.
- Введите Realm name: myrealm.
- Нажмите Create.

Ожидание: Вы переключитесь в контекст myrealm. Теперь все пользователи и клиенты будут изолированы в этой области.

Б) Создание Client (для Backend/Frontend)
- В меню слева выберите Clients -> Create client.
- Client type: OpenID Connect.
- Client ID: oaoth-test-client.
- Нажмите Next.
- Включите Client authentication (если это для Backend) или оставьте выключенным (для SPA Frontend). Для начала выключим (Public Client).
- Valid Redirect URIs: http://localhost:3000/* (для вашего будущего фронтенда).
- Web Origins: * (или http://localhost:3000).
- Нажмите Save.

В) Создание Пользователя
Меню Users -> Add user.
Username: testuser.
Нажмите Create.
Вкладка Credentials -> Set password.
Введите пароль (например, password) и выключите "Temporary".
Нажмите Save.


### Шаг 3: Backend сервис

* Создать Spring Boot приложение.
* Подключить Spring Security с OAuth2 Client.
* Настроить получение и валидацию Access Token от Keycloak.
* Создать пару защищенных REST API (GET/POST).

#### Создать Spring Boot приложение.


1) Через start.spring.io (рекомендуется)
2) Через IDE (IntelliJ / STS)
3) Вручную с spring init (если установлен CLI)

```cmd
rem Вручную с spring init (если установлен CLI)
spring init
```

Настройки проекта:
| Поле | Значение | 
|------|--------| 
| Project | Maven / Gradle | 
| Language | Java | 
| Spring Boot | 3.x (например, 3.3.0) | 
| Group | com.example | 
| Artifact | user-api | 
| Dependencies | Spring Web, Spring Security, Spring Boot DevTools |

```cmd
mvnw spring-boot:run
```
Примечание: Если Keycloak уже занял порт 8080, добавьте в application.properties строку: 

```properties
server.port=8081
```

#### Подключить Spring Security с OAuth2 Client.

```properties
spring.security.oauth2.resourceserver.jwt.issuer-uri=http://localhost:8080/realms/gkrealm
```


####  Настроить получение и валидацию Access Token от Keycloak.

```cmd
curl -X POST http://localhost:8080/realms/gkrealm/protocol/openid-connect/token ^
 -H "Content-Type: application/x-www-form-urlencoded" ^
 -d "client_id=oaoth-test-client" ^
 -d "username=testuser" ^
 -d "password=testuserpsw" ^
 -d "grant_type=password"
```
```json
{"access_token":"eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJEU0Z0OTNfYThmc0p4aUJET3FsTkRPNDhZdzN0WmVTdnRubHk5TXlQcU84In0.eyJleHAiOjE3NzA1NzkyNzcsImlhdCI6MTc3MDU3ODk3NywianRpIjoiOWQxMDI4NzEtMTBhNC00ZDhiLTk0MDgtMjc5NjVjNTQ0YTJmIiwiaXNzIjoiaHR0cDovL2xvY2FsaG9zdDo4MDgwL3JlYWxtcy9na3JlYWxtIiwiYXVkIjpbImJyb2tlciIsImFjY291bnQiXSwic3ViIjoiYTkxYjY5MjQtNjYyMy00OTU4LWE2ZDEtNzNhZTgwZWRiNDFmIiwidHlwIjoiQmVhcmVyIiwiYXpwIjoib2FvdGgtdGVzdC1jbGllbnQiLCJzaWQiOiIxNmJmMGNmYy1jNmEyLTQ1YjAtYWQ2Zi04OWMwZmU2NTRjZjMiLCJhY3IiOiIxIiwiYWxsb3dlZC1vcmlnaW5zIjpbImh0dHA6Ly9sb2NhbGhvc3Q6NTE3MyJdLCJyZWFsbV9hY2Nlc3MiOnsicm9sZXMiOlsiZGVmYXVsdC1yb2xlcy1na3JlYWxtIiwib2ZmbGluZV9hY2Nlc3MiLCJ1bWFfYXV0aG9yaXphdGlvbiJdfSwicmVzb3VyY2VfYWNjZXNzIjp7ImJyb2tlciI6eyJyb2xlcyI6WyJyZWFkLXRva2VuIl19LCJhY2NvdW50Ijp7InJvbGVzIjpbIm1hbmFnZS1hY2NvdW50IiwibWFuYWdlLWFjY291bnQtbGlua3MiLCJ2aWV3LXByb2ZpbGUiXX19LCJzY29wZSI6ImVtYWlsIHByb2ZpbGUiLCJlbWFpbF92ZXJpZmllZCI6dHJ1ZSwibmFtZSI6IlRlc3QgVXNlciIsInByZWZlcnJlZF91c2VybmFtZSI6InRlc3R1c2VyIiwiZ2l2ZW5fbmFtZSI6IlRlc3QiLCJmYW1pbHlfbmFtZSI6IlVzZXIiLCJlbWFpbCI6InRlc3RAZXhhbXBsZS5jb20ifQ.KOHefae8Nil5DY4r-Z0lIZkcKBuukNeSlEyxt780XnA-NzDN1yFfnh1lQnah-VB-SS3BRX3kJfbRZEe4xijF77w6RxfhNtUWCw1gyDAD_wh3gxxAQP8IslOLvc6URKsi51nEtPfON6B2aRiPcf7V4x1Q-D-damRCTfRnzdGCKBusxO-bCuJq73Szl1fwX14Lb-g_czGQ9NepbcewKxHgLgslTUTLebT9Zhx_PrOQNm1jD9xsBwAcqQWupMgtcu3UwhraJEFzJLIqt_2Uu7bfSSLcZUc-8HMtTU67nj-GIrm8tQ33QIhlYKpThianyvidZE0VcnODfSR34ebr_LCOJQ","expires_in":300,"refresh_expires_in":1800,"refresh_token":"eyJhbGciOiJIUzUxMiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJiMWY2ZTM5MS04NmI0LTQ2ZDEtODU0MS1kODM2MWUxMzAwOTMifQ.eyJleHAiOjE3NzA1ODA3NzcsImlhdCI6MTc3MDU3ODk3NywianRpIjoiZGZlMjc5ZGMtYjlmNS00ZmU1LWIxZjUtZjc4NWRjYmVjNjk5IiwiaXNzIjoiaHR0cDovL2xvY2FsaG9zdDo4MDgwL3JlYWxtcy9na3JlYWxtIiwiYXVkIjoiaHR0cDovL2xvY2FsaG9zdDo4MDgwL3JlYWxtcy9na3JlYWxtIiwic3ViIjoiYTkxYjY5MjQtNjYyMy00OTU4LWE2ZDEtNzNhZTgwZWRiNDFmIiwidHlwIjoiUmVmcmVzaCIsImF6cCI6Im9hb3RoLXRlc3QtY2xpZW50Iiwic2lkIjoiMTZiZjBjZmMtYzZhMi00NWIwLWFkNmYtODljMGZlNjU0Y2YzIiwic2NvcGUiOiJ3ZWItb3JpZ2lucyByb2xlcyBlbWFpbCBwcm9maWxlIGFjciBiYXNpYyJ9.knYN27o-4e0L_d_eUNC9SA0nZLlYsTHySZnmxSxQW-clJj4fDutcqJsRK9ge1Gk0mIEjE3zAB9nARDfs8AIyQA","token_type":"Bearer","not-before-policy":0,"session_state":"16bf0cfc-c6a2-45b0-ad6f-89c0fe654cf3","scope":"email profile"}
```

```cmd
curl -i -H "Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJEU0Z0OTNfYThmc0p4aUJET3FsTkRPNDhZdzN0WmVTdnRubHk5TXlQcU84In0.eyJleHAiOjE3NzA1NzkyNzcsImlhdCI6MTc3MDU3ODk3NywianRpIjoiOWQxMDI4NzEtMTBhNC00ZDhiLTk0MDgtMjc5NjVjNTQ0YTJmIiwiaXNzIjoiaHR0cDovL2xvY2FsaG9zdDo4MDgwL3JlYWxtcy9na3JlYWxtIiwiYXVkIjpbImJyb2tlciIsImFjY291bnQiXSwic3ViIjoiYTkxYjY5MjQtNjYyMy00OTU4LWE2ZDEtNzNhZTgwZWRiNDFmIiwidHlwIjoiQmVhcmVyIiwiYXpwIjoib2FvdGgtdGVzdC1jbGllbnQiLCJzaWQiOiIxNmJmMGNmYy1jNmEyLTQ1YjAtYWQ2Zi04OWMwZmU2NTRjZjMiLCJhY3IiOiIxIiwiYWxsb3dlZC1vcmlnaW5zIjpbImh0dHA6Ly9sb2NhbGhvc3Q6NTE3MyJdLCJyZWFsbV9hY2Nlc3MiOnsicm9sZXMiOlsiZGVmYXVsdC1yb2xlcy1na3JlYWxtIiwib2ZmbGluZV9hY2Nlc3MiLCJ1bWFfYXV0aG9yaXphdGlvbiJdfSwicmVzb3VyY2VfYWNjZXNzIjp7ImJyb2tlciI6eyJyb2xlcyI6WyJyZWFkLXRva2VuIl19LCJhY2NvdW50Ijp7InJvbGVzIjpbIm1hbmFnZS1hY2NvdW50IiwibWFuYWdlLWFjY291bnQtbGlua3MiLCJ2aWV3LXByb2ZpbGUiXX19LCJzY29wZSI6ImVtYWlsIHByb2ZpbGUiLCJlbWFpbF92ZXJpZmllZCI6dHJ1ZSwibmFtZSI6IlRlc3QgVXNlciIsInByZWZlcnJlZF91c2VybmFtZSI6InRlc3R1c2VyIiwiZ2l2ZW5fbmFtZSI6IlRlc3QiLCJmYW1pbHlfbmFtZSI6IlVzZXIiLCJlbWFpbCI6InRlc3RAZXhhbXBsZS5jb20ifQ.KOHefae8Nil5DY4r-Z0lIZkcKBuukNeSlEyxt780XnA-NzDN1yFfnh1lQnah-VB-SS3BRX3kJfbRZEe4xijF77w6RxfhNtUWCw1gyDAD_wh3gxxAQP8IslOLvc6URKsi51nEtPfON6B2aRiPcf7V4x1Q-D-damRCTfRnzdGCKBusxO-bCuJq73Szl1fwX14Lb-g_czGQ9NepbcewKxHgLgslTUTLebT9Zhx_PrOQNm1jD9xsBwAcqQWupMgtcu3UwhraJEFzJLIqt_2Uu7bfSSLcZUc-8HMtTU67nj-GIrm8tQ33QIhlYKpThianyvidZE0VcnODfSR34ebr_LCOJQ" http://localhost:8081/secure/user
```

####  Создать пару защищенных REST API (GET/POST).

Проверка.

```python
@'
import base64, json, sys
token = sys.argv[1]
header = token.split('.')[0]
# padding
header += '=' * (-len(header) % 4)
print(json.dumps(json.loads(base64.urlsafe_b64decode(header).decode()), indent=2))
'@ | python - "eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJEU0Z0OTNfYThmc0p4aUJET3FsTkRPNDhZdzN0WmVTdnRubHk5TXlQcU84In0.eyJleHAiOjE3NzA1NjIzODAsImlhdCI6MTc3MDU2MjA4MCwianRpIjoiNWU0NThmMmEtMThiYS00MTZmLThkMGUtOGIxM2RkNWI1YzJiIiwiaXNzIjoiaHR0cDovL2xvY2FsaG9zdDo4MDgwL3JlYWxtcy9na3JlYWxtIiwiYXVkIjpbImJyb2tlciIsImFjY291bnQiXSwic3ViIjoiYTkxYjY5MjQtNjYyMy00OTU4LWE2ZDEtNzNhZTgwZWRiNDFmIiwidHlwIjoiQmVhcmVyIiwiYXpwIjoib2F1dGgtYmFjay1jbGllbnQiLCJzaWQiOiIzZmE4ZDhjNS1kMTc4LTQ0YWEtYWNjZi01ZDFhNzhlY2FkOWMiLCJhY3IiOiIxIiwiYWxsb3dlZC1vcmlnaW5zIjpbIioiXSwicmVhbG1fYWNjZXNzIjp7InJvbGVzIjpbImRlZmF1bHQtcm9sZXMtZ2tyZWFsbSIsIm9mZmxpbmVfYWNjZXNzIiwidW1hX2F1dGhvcml6YXRpb24iXX0sInJlc291cmNlX2FjY2VzcyI6eyJicm9rZXIiOnsicm9sZXMiOlsicmVhZC10b2tlbiJdfSwiYWNjb3VudCI6eyJyb2xlcyI6WyJtYW5hZ2UtYWNjb3VudCIsIm1hbmFnZS1hY2NvdW50LWxpbmtzIiwidmlldy1wcm9maWxlIl19fSwic2NvcGUiOiJlbWFpbCBwcm9maWxlIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsIm5hbWUiOiJUZXN0IFVzZXIiLCJwcmVmZXJyZWRfdXNlcm5hbWUiOiJ0ZXN0dXNlciIsImdpdmVuX25hbWUiOiJUZXN0IiwiZmFtaWx5X25hbWUiOiJVc2VyIiwiZW1haWwiOiJna29yb2Jrb3ZAZ21haWwuY29tIn0.XFoSvWgFoaBqeiDRJONBubml9ckQNLJ-hJYKv4AcGSQG7V3vw0omuOEW9jk5rustYs5M_Z9Fwv8BcyTlgndLqwFCk8J4ZrQkm5h1WfH2Zh3YJ8R_o3q9wC6uRa8T9MvoA78asVG9zPkiSlJUbkhYFS0duniUvCfq5g2qey_7bi7KDbg4Bqan5zvJmc0N_JFQpNSBOUnKZJJc8bksnTNHkDesHo8EtlMOyjslxgEHOu2clvZd0prYJDuKwPPNH4s7ghR5U2-rKkTSby3nhEGbYdu-dKFdWA7PliJfj3iRKBqgRRaRlrZdLXEOtJjTB4dNoCbWbwtwzIBxe1NXd1V8ow"
```

```powershell
$token = "eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJEU0Z0OTNfYThmc0p4aUJET3FsTkRPNDhZdzN0WmVTdnRubHk5TXlQcU84In0.eyJleHAiOjE3NzA1NjIzODAsImlhdCI6MTc3MDU2MjA4MCwianRpIjoiNWU0NThmMmEtMThiYS00MTZmLThkMGUtOGIxM2RkNWI1YzJiIiwiaXNzIjoiaHR0cDovL2xvY2FsaG9zdDo4MDgwL3JlYWxtcy9na3JlYWxtIiwiYXVkIjpbImJyb2tlciIsImFjY291bnQiXSwic3ViIjoiYTkxYjY5MjQtNjYyMy00OTU4LWE2ZDEtNzNhZTgwZWRiNDFmIiwidHlwIjoiQmVhcmVyIiwiYXpwIjoib2F1dGgtYmFjay1jbGllbnQiLCJzaWQiOiIzZmE4ZDhjNS1kMTc4LTQ0YWEtYWNjZi01ZDFhNzhlY2FkOWMiLCJhY3IiOiIxIiwiYWxsb3dlZC1vcmlnaW5zIjpbIioiXSwicmVhbG1fYWNjZXNzIjp7InJvbGVzIjpbImRlZmF1bHQtcm9sZXMtZ2tyZWFsbSIsIm9mZmxpbmVfYWNjZXNzIiwidW1hX2F1dGhvcml6YXRpb24iXX0sInJlc291cmNlX2FjY2VzcyI6eyJicm9rZXIiOnsicm9sZXMiOlsicmVhZC10b2tlbiJdfSwiYWNjb3VudCI6eyJyb2xlcyI6WyJtYW5hZ2UtYWNjb3VudCIsIm1hbmFnZS1hY2NvdW50LWxpbmtzIiwidmlldy1wcm9maWxlIl19fSwic2NvcGUiOiJlbWFpbCBwcm9maWxlIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsIm5hbWUiOiJUZXN0IFVzZXIiLCJwcmVmZXJyZWRfdXNlcm5hbWUiOiJ0ZXN0dXNlciIsImdpdmVuX25hbWUiOiJUZXN0IiwiZmFtaWx5X25hbWUiOiJVc2VyIiwiZW1haWwiOiJna29yb2Jrb3ZAZ21haWwuY29tIn0.XFoSvWgFoaBqeiDRJONBubml9ckQNLJ-hJYKv4AcGSQG7V3vw0omuOEW9jk5rustYs5M_Z9Fwv8BcyTlgndLqwFCk8J4ZrQkm5h1WfH2Zh3YJ8R_o3q9wC6uRa8T9MvoA78asVG9zPkiSlJUbkhYFS0duniUvCfq5g2qey_7bi7KDbg4Bqan5zvJmc0N_JFQpNSBOUnKZJJc8bksnTNHkDesHo8EtlMOyjslxgEHOu2clvZd0prYJDuKwPPNH4s7ghR5U2-rKkTSby3nhEGbYdu-dKFdWA7PliJfj3iRKBqgRRaRlrZdLXEOtJjTB4dNoCbWbwtwzIBxe1NXd1V8ow"
$header = $token.Split('.')[0]
# padding
$header += "=" * ((4 - $header.Length % 4) % 4)
[System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($header)) | ConvertFrom-Json
```

### Шаг 4: Frontend сервис

* Создать SPA на React.
* Реализовать логин через Keycloak (OIDC Authorization Code Flow).
* Получать Access Token и использовать его для запросов к backend.
* Добавить вывод информации о пользователе (имя, email).
* Опционально: добавить SSR через Next.js и интеграцию с токенами.

**Как запустить фронтенд**

Перезапусти backend (нужен CORS).
Запусти фронт:
```cmd
cd react-spa
npm install
npm run dev
```
Открой: http://localhost:5173


### Шаг 5: Создание токенов и безопасности

* Настроить refresh token и автоматическое обновление.
* Добавить logout с Keycloak.
* Попробовать разные scope и claims.
* Тестировать защиту backend с неправильными токенами.

**Дополнительно** — улучшение аутентификации:

**TODO Plan:**

- PKCE flow
- refresh tokens
- multiple resource servers
- role-based access (scope, roles)
- introspection vs JWT

OAuth 2.0 / OIDC
* SSO для бизнес-пользователей и партнёров банка: 
  - завести отдельные realm/clients (или отдельные клиенты) для web и partner-portal
  - подключить IdP (Keycloak) к корпоративному источнику пользователей (LDAP/AD) и настроить federation
  - включить SSO и проверить бесшовный логин между порталами
* Authorization Code Flow (web) + Client Credentials Flow (service-to-service):
  - web-клиенты используют Auth Code + PKCE
  - сервисы получают токены по client_credentials и ходят в backend
  - добавить в демо отдельный “service client” и защищённый сервисный endpoint
* Scopes, roles, claims под бизнес-домены:
  - описать домены (платежи, лояльность, партнёрские API) и сопоставить им scopes
  - создать realm/client roles и назначить пользователям/сервисам
  - добавить маппинг ролей/атрибутов в claims
* Распространение identity-контекста:
  - прокинуть access token от фронта до backend
  - добавить внутренний сервис, который принимает токен и логирует контекст (sub, roles, scope)
  - проверить, что контекст проходит без потерь по цепочке вызовов

JWT / JWKS
* Подпись и валидация JWT:
  - включить детальную проверку iss/aud/exp/nbf
  - логировать отклонённые токены и причины
* Проверка по JWKS + rotation без downtime:
  - принудительно обновить ключи в IdP (Keycloak) и убедиться, что backend подтягивает новый JWK
  - проверить сценарий: валидный токен до ротации + новый токен после
* Контроль claims для авторизации:
  - ввести правила доступа по aud/scope/roles
  - убедиться, что неверный scope/role даёт 403

PKI и TLS
* TLS для внешних и внутренних API:
  - включить HTTPS для backend
  - проверить доступ по HTTPS только с валидным сертификатом
* Сертификаты, trust-chain, mTLS:
  - создать тестовый CA и выпустить клиентский сертификат
  - включить mTLS для одного из endpoint’ов
  - проверить отказ без клиентского сертификата
* Сертификаты для ingress/API gateway:
  - подготовить конфиг для ingress (или reverse proxy), проксирующего к backend
  - проверить, что цепочка сертификатов корректна


### Шаг 6: (Опционально) Kubernetes

* Перенести все сервисы в Pods.
* Настроить Service и Ingress для доступа к фронту и Keycloak.
* Проверить OAuth2/OIDC flow в Kubernetes окружении.

#### Рекомендации

* Сначала сделать полностью рабочий проект через Docker.
* Проверять каждый сервис отдельно перед интеграцией.
* Логи Keycloak и Spring Boot помогают быстро находить проблемы с токенами.
* Документация Keycloak: [https://www.keycloak.org/docs/latest/server_admin/](https://www.keycloak.org/docs/latest/server_admin/)
* Spring Security OAuth2: [https://spring.io/projects/spring-security](https://spring.io/projects/spring-security)


#### 1.1 должны быть: 
- Docker
- kubectl
- minikube

Проверка:
```bash
docker version
kubectl version --client
minikube version
```

#### 1.2 Запуск minikube (ВАЖНО)

Будем использовать docker driver.

```bash
minikube start --driver=docker --cpus=4  --memory=6g
```

Проверка:

```
kubectl get nodes
```

#### 1.3 Включаем ingress
```bash
minikube addons enable ingress
```

Ждём:
```bash
kubectl get pods -n ingress-nginx
```

💡  After the addon is enabled, please run "minikube tunnel" and your ingress resources would be available at "127.0.0.1"

#### 2️⃣ Архитектура namespaces


```bash
kubectl create namespace auth
kubectl create namespace backend
kubectl create namespace frontend
```

#### 3️⃣ Keycloak в Kubernetes (auth namespace)
#### 3.1 Keycloak

- OpenID Connect compliant
- OAuth2 fully


#### 3.2 Deployment Keycloak (dev-режим)

keycloak-deployment.yaml

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: keycloak
  namespace: auth
spec:
  replicas: 1
  selector:
    matchLabels:
      app: keycloak
  template:
    metadata:
      labels:
        app: keycloak
    spec:
      containers:
        - name: keycloak
          image: quay.io/keycloak/keycloak:25.0.2
          args: ["start-dev"]
          env:
            - name: KEYCLOAK_ADMIN
              value: admin
            - name: KEYCLOAK_ADMIN_PASSWORD
              value: admin
          ports:
            - containerPort: 8080
```

Применяем:
```bash
kubectl apply -f keycloak-deployment.yaml
```

keycloak-service.yaml

```yaml
apiVersion: v1
kind: Service
metadata:
  name: keycloak
  namespace: auth
spec:
  selector:
    app: keycloak
  ports:
    - port: 8080
      targetPort: 8080
```

Применяем:
```bash
kubectl apply -f keycloak-service.yaml
```

#### 3.3 Ingress для Keycloak

keycloak-ingress.yaml

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: keycloak
  namespace: auth
spec:
  rules:
    - host: keycloak.local
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: keycloak
                port:
                  number: 8080
```
Добавляем:

```yaml
kubectl apply -f keycloak-ingress.yaml
```

#### 3.4 Добавляем host в /etc/hosts

```bash
minikube ip
```

```bash
cd C:\Windows\System32\drivers\etc\
# open hosts file and add
<MINIKUBE_IP> keycloak.local
```
Проверка в браузере:

http://keycloak.local


## Что такое ReplicaSet и зачем он нужен?»

ReplicaSet — это контроллер Kubernetes, который гарантирует нужное количество pod’ов.
Обычно он создаётся Deployment’ом и сам по себе не используется напрямую.
При каждом обновлении Deployment создаёт новый ReplicaSet, а старые сохраняются для rollback’а.
В проде это позволяет быстро откатиться на предыдущую версию без пересборки образов.

# Troubleshooting 

```bash

kubectl apply -f keycloak-deployment.yaml -n auth
kubectl rollout status deploy/keycloak -n auth

kubectl port-forward svc/keycloak 8080:8080 -n auth


kubectl run curltest  -n auth --rm -it  --image=curlimages/curl -- sh
curl -v http://keycloak:8080/admin/master/console/#/master/clients

# Проверить nginx ingress ЛОГИ
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --tail=50

kubectl logs deploy/keycloak -n auth | grep -E "Listening|HTTP"


# verify the status of the resources in the auth and ingress-nginx namespaces
kubectl get pods,svc,ingress -n auth && kubectl get pods -n ingress-nginx

# check the details of the service and ingress in the auth namespace to identify the port mismatch.
kubectl get svc keycloak -n auth -o yaml && kubectl get ingress keycloak -n auth -o yaml

# check the service endpoints to ensure the keycloak service is correctly pointing to the pod's IP and port.
kubectl get endpoints keycloak -n auth

 # check the logs of the Keycloak pod to verify if the application is running and listening on the expected port.
kubectl logs -l app=keycloak -n auth --tail=100

# check the Ingress Controller logs to determine the cause of the 502 error when connecting to the keycloak service.
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --tail=50

# re-verify the active endpoints for the keycloak service in the auth namespace to ensure they are current and matching the pod status.
kubectl get ep keycloak -n auth

# check the Nginx Ingress Controller logs for recent 502 errors to understand why it's failing to connect to the backend service.
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --tail=20 | grep "502"

# use a temporary curl pod to test connectivity to the keycloak service from within the cluster, which will help determine if the issue is with the service itself or the Ingress.
kubectl run curl-test --image=curlimages/curl --restart=Never -n auth -- curl -v http://keycloak:80/health

# kubectl logs curl-test -n auth

# Проверяю, что Ingress привязался к адресу.
kubectl get ingress keycloak -n auth

# Запустите туннель (это обязательно для проброса трафика на Ingress): Откройте новое окно терминала и выполните:
start minikube tunnel


```

## kubectl config contexts
```bash

kubectl config get-contexts

# Переключиться на Docker Desktop кластер
kubectl config use-context docker-desktop

# Вернуться к Minikube
kubectl config use-context minikube

# Отобразить информацию о кластере
kubectl cluster-info

```

## Как запустить без minikube tunnel
На Windows с драйвером docker сеть контейнеров изолирована от хоста. minikube tunnel — это стандартный способ пробросить трафик, но есть альтернативы:

### Вариант А: kubectl port-forward (Самый простой)
Вы можете вручную пробросить порт 80 (или любой другой) напрямую на Ingress-контроллер. В терминале:

```bash
kubectl port-forward -n ingress-nginx service/ingress-nginx-controller 80:80
```
Если порт 80 занят, используйте 8080:80, но тогда адрес будет http://keycloak.local:8080.

### Вариант Б: Использование minikube ip (Только если IP доступен)
Узнайте IP: minikube ip
Пропишите этот IP в hosts вместо 127.0.0.1:
<MINIKUBE_IP> keycloak.local
Примечание: На Windows с драйвером docker этот IP часто недоступен напрямую без туннеля.

### Вариант В: NodePort
Вы можете изменить тип сервиса Ingress-контроллера на NodePort, тогда он будет доступен по minikube ip и случайному порту (30000-32767). Но для Keycloak это неудобно, так как он чувствителен к портам в URL.

Рекомендация: minikube tunnel является самым правильным способом для эмуляции реальной работы Ingress/LoadBalancer. Если он вам мешает, используйте kubectl port-forward.

# Add Custom Keycloak Theme & Demo Flows

## Step 4 (continued): Frontend service

### Three core flows for the demo

We use three important flows to understand the basics:

1) **Standard Flow (Authorization Code + PKCE)** ? recommended for production SPA.
2) **Direct Access Grants (Password Grant)** ? demo/training only.
3) **Device Authorization Grant** ? for devices without browser/keyboard.

The UI contains tabs for each flow.

### Keycloak client settings

Create a **public** client in `gkrealm`:

- Client ID: `oaoth-test-client`
- Valid Redirect URIs: `http://localhost:5173/*`
- Web Origins: `http://localhost:5173`
- Direct Access Grants: enable only if you need the password grant demo.
- Device Authorization Grant: enable if you want device flow.

### Where claims come from

- **Access token claims** come from the JWT issued by `/protocol/openid-connect/token`.
- **ID token claims** are only for OIDC (Standard flow).
- **UserInfo** comes from `/protocol/openid-connect/userinfo`.

### Custom Keycloak theme (login UI)

If you want a custom login design, use a **Keycloak Theme** (not a SPA form):

1) Create folders on the Keycloak host:

```
/opt/keycloak/themes/mytheme
/opt/keycloak/themes/mytheme/login
```

2) `theme.properties`:

```
parent=keycloak
import=common/keycloak
styles=css/login.css
```

3) CSS:

```
/opt/keycloak/themes/mytheme/login/resources/css/login.css
```

4) (Optional) Copy and edit templates:

```
/opt/keycloak/themes/keycloak/login/login.ftl
```

5) Enable the theme:

Realm Settings -> Themes -> Login Theme -> `mytheme`

Restart Keycloak if the theme is mounted via Docker.


# Flow Explanation

## Что происходит когда ты вызываешь http://localhost:8081/secure/user с токеном

1) Запрос приходит в Spring Security Filter Chain.
2) BearerTokenAuthenticationFilter видит Authorization: Bearer ....
3) Токен пытается декодироваться и проверяться:
- проверка подписи по JWK (из jwk-set-uri)
- проверка exp/nbf
- проверка iss (если задан issuer-uri)
4) Если всё ок — создаётся JwtAuthenticationToken и кладётся в SecurityContext.
5) Контроллер /secure/user получает @AuthenticationPrincipal Jwt.
6) Возвращаются jwt.getClaims().

## Когда и зачем Java ходит на jwk-set-uri
Когда:
- При первой валидации токена (лениво).
- Потом ключи кешируются.
- Если подпись не проходит (например, ключи ротуются) — повторно скачивает JWK.
- Если не ходить — подпись проверить невозможно, и токен не будет принят.

## Login with Keycloak


# Redirects and data exchange (detailed)

Below is a detailed walkthrough of all redirects and data involved in the **Standard Flow (Authorization Code + PKCE)**.
For each GET/POST you can see **what triggers it** (browser redirect or JavaScript function) and **what response arrives**.

1. **SPA loads** `http://localhost:5173/`
Triggered by: **browser** (user opens URL).
Response: `index.html` + bundled JS/CSS from Vite.

2. **Keycloak JS initializes**
Triggered by: `keycloak.init(...)` in `react-spa/src/App.jsx`.
Network: the SPA keycloak-js function performs a **silent SSO check** in a hidden iframe.

Why it exists:
- It lets the SPA detect an **existing Keycloak session** without redirecting the whole page.
- If the user already logged in in another tab, the SPA can pick it up silently.

What request is sent (GET in hidden iframe):

```
GET http://localhost:8080/realms/gkrealm/protocol/openid-connect/auth
  ?client_id=oaoth-test-client
  &redirect_uri=http://localhost:5173/silent-check-sso.html
  &response_type=code
  &scope=openid
  &prompt=none
  &state=...
  &nonce=...
  &code_challenge=... (PKCE)
  &code_challenge_method=S256
```

What comes back:
- **200 (session valid):** Keycloak returns a page that posts the result back to the SPA iframe. keycloak-js sets `authOk=true`.
- **302 (no session):** Keycloak redirects to login inside the iframe; keycloak-js treats the user as **not authenticated** (`authOk=false`).

In both cases, the browser location does not change because this happens inside a hidden iframe.

3. **Login button**
Triggered by: `keycloak.login()` in `react-spa/src/App.jsx`.
This **redirects the browser** to Keycloak Authorization Endpoint (GET):

```
GET http://localhost:8080/realms/gkrealm/protocol/openid-connect/auth
  ?client_id=oaoth-test-client
  &redirect_uri=http://localhost:5173/
  &response_type=code
  &scope=openid%20profile%20email
  &code_challenge=... (PKCE)
  &code_challenge_method=S256
  &state=...
  &nonce=...
```

Response: **HTML login page** from Keycloak (HTTP 200).

4. **User submits login form** (Keycloak page)
Triggered by: **browser form POST** on Keycloak login page.
Response: if credentials are valid, **302 Redirect** back to SPA:

```
HTTP/1.1 302 Found
Location: http://localhost:5173/?code=AUTH_CODE&state=...
```

5. **SPA receives authorization code**
Triggered by: **browser navigation** (Location: http://localhost:5173/?code=AUTH_CODE&state=...) back to SPA.
Response: `index.html` (SPA loads again), now URL contains `code` and `state`.

What happens next:
- The SPA bootstraps and runs `keycloak.init(...)` in `react-spa/src/App.jsx`.
- The SPA keycloak-js function reads `code` + `state` from the **current URL** and validates `state`.
- If valid, it **automatically sends** a POST to the token endpoint to exchange `code` for tokens. See next step: **Token exchange**

POST is initiated **by SPA JavaScript**, but the network call itself is done inside the SPA keycloak-js function.
The line that triggers it in our code is the `keycloak.init(...)` call in `react-spa/src/App.jsx`.

Code reference:

```jsx
// react-spa/src/App.jsx
keycloak
  .init({
    onLoad: "check-sso",
    pkceMethod: "S256",
    checkLoginIframe: true,
    silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`
  })
  .then(async (authOk) => {
    // ...
  })
  .catch((err) => {
    // ...
  });
```

6. **Token exchange**
Triggered by: **SPA keycloak-js function** after `keycloak.init(...)` sees `code` + `state` in the URL.
Request:

```
POST http://localhost:8080/realms/gkrealm/protocol/openid-connect/token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code
client_id=oaoth-test-client
code=AUTH_CODE
redirect_uri=http://localhost:5173/
code_verifier=... (PKCE)
```

Response: **JSON with tokens** (HTTP 200):

- `access_token` (JWT) ? used to call backend API.
- `id_token` (JWT) ? identity claims for the SPA.
- `refresh_token` ? used for refresh.

7. **UserInfo (optional)**
Triggered by: `keycloak.loadUserInfo()` call in `react-spa/src/App.jsx` after successful login (not a button).
Request:

```
GET http://localhost:8080/realms/gkrealm/protocol/openid-connect/userinfo
Authorization: Bearer <access_token>
```

Response: **JSON user profile** (HTTP 200).

8. **SPA calls backend**
Triggered by: **button click** in the SPA, which calls `fetch(...)` in `react-spa/src/App.jsx` (button ?Backend /secure/user?).
Request:

```
GET http://localhost:8081/secure/user
Authorization: Bearer <access_token>
```

Response: **JSON claims** from the backend (HTTP 200).

9. **Backend validates JWT**
Triggered by: Spring Security `BearerTokenAuthenticationFilter`.
Network: first validation triggers **JWK fetch** from `jwk-set-uri` if cache is empty.
Request:

```
GET http://localhost:8080/realms/gkrealm/protocol/openid-connect/certs
```

Response: **JSON Web Key Set** (HTTP 200).
Subsequent validations use the **cache** (no network call until cache expires).

# Where data comes from

- **Redirects**: only between SPA and Keycloak.
- **Tokens**: issued by Keycloak token endpoint.
- **Claims**: extracted from access/id tokens and `/userinfo` endpoint.


# Flow diagram (ASCII)

```
[User] 
  |
  | open http://localhost:5173/
  v
[Browser -> SPA]
  |  GET / (index.html + JS bundle)
  |  JS: keycloak.init(...) 
  v
[Keycloak JS Adapter]
  |  (if not logged in)
  |  keycloak.login() -> browser redirect
  v
[Keycloak Authorization Endpoint]
  |  GET /protocol/openid-connect/auth
  |  -> login page (HTML)
  v
[User]
  |  submits login form
  v
[Keycloak]
  |  POST /login-actions/authenticate
  |  -> 302 redirect back to SPA with code + state
  v
[Browser -> SPA]
  |  GET /?code=AUTH_CODE&state=...
  |  JS: keycloak.init(...) detects code/state
  v
[Keycloak Token Endpoint]
  |  POST /protocol/openid-connect/token
  |  -> JSON { access_token, id_token, refresh_token }
  v
[SPA]
  |  (optional) GET /protocol/openid-connect/userinfo
  |  -> JSON user profile
  v
[Backend API]
  |  GET http://localhost:8081/secure/user
  |  Authorization: Bearer <access_token>
  v
[Spring Security]
  |  (first time) GET /protocol/openid-connect/certs
  |  -> JWK Set (cached)
  |  validate JWT -> return claims
  v
[SPA renders response]
```
