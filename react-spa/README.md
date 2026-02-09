# React SPA (Keycloak OIDC)

## Quick start

```bash
cd react-spa
npm install
npm run dev
```

Open: http://localhost:5173

## Configuration

Set environment variables (optional). Defaults match the local Keycloak + backend used in this repo.

```
VITE_KEYCLOAK_URL=http://localhost:8080
VITE_KEYCLOAK_REALM=gkrealm
VITE_KEYCLOAK_CLIENT_ID=oaoth-test-client
VITE_API_BASE=http://localhost:8081
```

You can put them in `react-spa/.env`.

## Flows in UI

This demo shows three flows:

1) **Standard Flow (Authorization Code + PKCE)** — recommended for production SPAs.
2) **Direct Access Grants (Password Grant)** — demo/training only.
3) **Device Authorization Grant** — for devices without browser/keyboard.

## Language toggle

Use the RU/EN buttons at the top of the page to switch UI language.

## Keycloak client settings

Create a **public** client in realm `gkrealm` with:

- Client ID: `oaoth-test-client` (or match `VITE_KEYCLOAK_CLIENT_ID`)
- Valid redirect URIs: `http://localhost:5173/*`
- Web origins: `http://localhost:5173`
- **Direct Access Grants**: Enable only if you want the password grant demo.
- **Device Authorization Grant**: Enable to use device flow.

Users who can log in are any users in the realm that have valid credentials and are allowed by the client.

## Claims source

- **Access token claims** come from the JWT access token (`/protocol/openid-connect/token`).
- **ID token claims** are issued in OIDC flows (Standard flow).
- **UserInfo** comes from `/protocol/openid-connect/userinfo`.

## Custom Keycloak theme (login UI)

If you want a branded login screen without changing flows, customize Keycloak theme:

1) Create a new theme folder on the Keycloak server:

```
/opt/keycloak/themes/mytheme
/opt/keycloak/themes/mytheme/login
```

2) Add `theme.properties`:

```
parent=keycloak
import=common/keycloak
styles=css/login.css
```

3) Add your CSS in:

```
/opt/keycloak/themes/mytheme/login/resources/css/login.css
```

4) (Optional) Copy and edit templates from the default theme:

```
/opt/keycloak/themes/keycloak/login/login.ftl
```

5) Enable in Admin Console:

Realm Settings -> Themes -> Login Theme -> `mytheme`

Restart Keycloak if you mounted themes via Docker.
