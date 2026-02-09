import { Fragment, useEffect, useMemo, useState } from "react";
import keycloak from "./keycloak";
import { stepTexts } from "./steps";
import { uiTexts } from "./i18n";

const apiBase = import.meta.env.VITE_API_BASE || "http://localhost:8081";
const keycloakUrl = import.meta.env.VITE_KEYCLOAK_URL || "http://localhost:8080";
const keycloakRealm = import.meta.env.VITE_KEYCLOAK_REALM || "gkrealm";
const keycloakClientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || "oaoth-test-client";

const tokenUrl = `${keycloakUrl}/realms/${keycloakRealm}/protocol/openid-connect/token`;
const userInfoUrl = `${keycloakUrl}/realms/${keycloakRealm}/protocol/openid-connect/userinfo`;
const deviceAuthUrl = `${keycloakUrl}/realms/${keycloakRealm}/protocol/openid-connect/auth/device`;
const initialHref = typeof window !== "undefined" ? window.location.href : "";

const flows = {
  standard: { ru: "Standard (Auth Code + PKCE)", en: "Standard (Auth Code + PKCE)" },
  direct: { ru: "Direct Access Grants (Password)", en: "Direct Access Grants (Password)" },
  device: { ru: "Device Authorization Grant", en: "Device Authorization Grant" }
};

function formatEpochSeconds(value) {
  if (!value) return "-";
  const date = new Date(value * 1000);
  return date.toLocaleString();
}

function formatEpochSecondsMsk(value) {
  if (!value) return "-";
  const date = new Date(value * 1000);
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short"
  }).format(date);
}

function formatJson(value) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function decodeJwtPayload(token) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  const payload = parts[1];
  const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
  const json = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(json);
}

function getRealmRoles(tokenParsed) {
  const realmAccess = tokenParsed?.realm_access?.roles;
  if (!Array.isArray(realmAccess)) return [];
  return realmAccess;
}


function maskToken(token) {
  if (!token) return "-";
  if (token.length <= 20) return token;
  return `${token.slice(0, 12)}...${token.slice(-8)}`;
}

function maskTokenShort(token) {
  if (!token) return "-";
  if (token.length <= 12) return token;
  return `${token.slice(0, 5)}...${token.slice(-5)}`;
}

function formatJsonInline(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}


function formatUrlForDisplay(url) {
  if (!url || url === "not initialized") return url;
  try {
    const parsed = new URL(url);
    const params = [];
    parsed.searchParams.forEach((val, key) => {
      params.push(`${key}=${decodeURIComponent(val)}`);
    });
    const query = params.length ? `?${params.join("&")}` : "";
    return `${parsed.origin}${parsed.pathname}${query}`;
  } catch {
    return url;
  }
}

function extractAuthParams(url) {
  if (!url) return { code: null, state: null };
  try {
    const parsed = new URL(url);
    let code = parsed.searchParams.get("code");
    let state = parsed.searchParams.get("state");
    if ((!code || !state) && parsed.hash) {
      const hash = parsed.hash.startsWith("#") ? parsed.hash.slice(1) : parsed.hash;
      const hashParams = new URLSearchParams(hash);
      code = code || hashParams.get("code");
      state = state || hashParams.get("state");
    }
    return { code, state };
  } catch {
    return { code: null, state: null };
  }
}

function isLongText(value, limit = 60) {
  if (!value) return false;
  return String(value).length > limit;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeFlow, setActiveFlow] = useState("standard");
  const [lang, setLang] = useState(() => {
    const stored = localStorage.getItem("ui_lang");
    return stored === "en" || stored === "ru" ? stored : "ru";
  });
  const [arrivalUrl] = useState(() => initialHref);
  const [loginRedirectFlag] = useState(() => {
    if (typeof window === "undefined") return false;
    const flag = sessionStorage.getItem("kc_login_redirect");
    if (flag) sessionStorage.removeItem("kc_login_redirect");
    return flag === "1";
  });
  const [pkceVerifier, setPkceVerifier] = useState(() => {
    if (typeof window === "undefined") return null;
    return sessionStorage.getItem("kc_pkce_verifier");
  });
  const referrer = typeof document !== "undefined" ? document.referrer : "";

  const [auth, setAuth] = useState({
    accessToken: null,
    refreshToken: null,
    tokenParsed: null,
    idTokenParsed: null
  });
  const [userInfo, setUserInfo] = useState(null);
  const [apiResult, setApiResult] = useState(null);
  const [apiMeta, setApiMeta] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [lastRefreshAt, setLastRefreshAt] = useState(null);
  const [initCheck, setInitCheck] = useState("pending");
  const [initResponse, setInitResponse] = useState("-");
  const [authCode, setAuthCode] = useState(null);
  const [authState, setAuthState] = useState(null);
  const [capturedPkce, setCapturedPkce] = useState(null);

  const [urlCode] = useState(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    let code = params.get("code");
    if (!code && window.location.hash) {
      const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
      const hashParams = new URLSearchParams(hash);
      code = hashParams.get("code");
    }
    return code;
  });

  const [form, setForm] = useState({ username: "", password: "" });
  const [loading, setLoading] = useState(false);

  const [deviceState, setDeviceState] = useState({
    userCode: null,
    verificationUri: null,
    verificationUriComplete: null,
    deviceCode: null,
    interval: 5,
    expiresAt: null,
    status: "idle"
  });

  const authenticated = Boolean(auth.accessToken);
  const roles = useMemo(() => getRealmRoles(auth.tokenParsed), [auth.tokenParsed]);

  const tokenSummary = useMemo(() => {
    if (!auth.tokenParsed) return null;
    return {
      preferred_username: auth.tokenParsed.preferred_username,
      name: auth.tokenParsed.name,
      email: auth.tokenParsed.email,
      exp: auth.tokenParsed.exp,
      iat: auth.tokenParsed.iat,
      aud: auth.tokenParsed.aud,
      azp: auth.tokenParsed.azp
    };
  }, [auth.tokenParsed]);
  const t = uiTexts[lang];
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const currentUrl = typeof window !== "undefined" ? window.location.href : "";
  const arrivalParams = useMemo(
    () => extractAuthParams(arrivalUrl || currentUrl),
    [arrivalUrl, currentUrl]
  );
  const effectiveAuthCode = authCode || arrivalParams.code;
  const effectiveAuthState = authState || arrivalParams.state;
  const silentCheckRedirectUri = origin ? `${origin}/silent-check-sso.html` : "";
  const hasAuthParams = Boolean(authCode) || Boolean(authState) || (arrivalUrl || "").includes("code=");
  const wasAuthRedirect = hasAuthParams || loginRedirectFlag;
  const pkceVerifierPlaceholder = "<pkce_verifier>";
  const arrivalHasCodeParam = /[?&]code=/.test(arrivalUrl || currentUrl || "");
  const noRedirectMessage = "No redirect from the login page was detected, and no `code` parameter is present.";
  const redirectUri = origin ? `${origin}/` : "<redirect_uri>";
  const pkceVerifierDisplay = pkceVerifier || pkceVerifierPlaceholder;
  const redirectUriEncoded = encodeURIComponent(redirectUri);
  const codeEncoded = encodeURIComponent(effectiveAuthCode || "<code>");
  const verifierEncoded = encodeURIComponent(pkceVerifierDisplay);

  useEffect(() => {
    localStorage.setItem("ui_lang", lang);
  }, [lang]);

  useEffect(() => {
    let mounted = true;

    // Try to capture PKCE verifier before init clears it
    try {
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith("kc-callback-")) {
          const val = JSON.parse(sessionStorage.getItem(key));
          if (val && val.pkceCodeVerifier) {
            setCapturedPkce(val.pkceCodeVerifier);
            break;
          }
        }
      }
    } catch (e) {
      console.warn("Failed to capture PKCE verifier:", e);
    }

    keycloak.onAuthSuccess = () => {
      if (!mounted) return;
      setAuth({
        accessToken: keycloak.token,
        refreshToken: keycloak.refreshToken,
        tokenParsed: keycloak.tokenParsed || null,
        idTokenParsed: keycloak.idTokenParsed || null
      });
      setError(null);
      setNotice(null);
    };

    keycloak.onAuthLogout = () => {
      if (!mounted) return;
      setAuth({ accessToken: null, refreshToken: null, tokenParsed: null, idTokenParsed: null });
      setUserInfo(null);
      setApiResult(null);
      setNotice(null);
    };

    keycloak.onTokenExpired = async () => {
      try {
        await keycloak.updateToken(30);
        if (!mounted) return;
        setAuth({
          accessToken: keycloak.token,
          refreshToken: keycloak.refreshToken,
          tokenParsed: keycloak.tokenParsed || null,
          idTokenParsed: keycloak.idTokenParsed || null
        });
      } catch (err) {
        if (mounted) setError(`Token refresh failed: ${String(err)}`);
      }
    };

    const initOptions = {
      onLoad: "check-sso",
      pkceMethod: "S256",
      checkLoginIframe: false
    };
    if (silentCheckRedirectUri) {
      initOptions.silentCheckSsoRedirectUri = silentCheckRedirectUri;
    }

    if (!pkceVerifier && arrivalParams.state && typeof window !== "undefined") {
      const stored = localStorage.getItem(`kc-callback-${arrivalParams.state}`);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (parsed?.pkceCodeVerifier) {
            sessionStorage.setItem("kc_pkce_verifier", parsed.pkceCodeVerifier);
            setPkceVerifier(parsed.pkceCodeVerifier);
          }
        } catch {
          // ignore invalid storage
        }
      }
    }

    keycloak
      .init(initOptions)
      .then(async (authOk) => {
        if (!mounted) return;
        const params = new URLSearchParams(window.location.search);
        let code = params.get("code");
        let state = params.get("state");
        if (!code && window.location.hash) {
          const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
          const hashParams = new URLSearchParams(hash);
          code = hashParams.get("code");
          state = hashParams.get("state");
        }
        setAuthCode(code);
        setAuthState(state);
        setInitCheck(authOk ? "auth" : "anon");
        setInitResponse(authOk ? "200" : "302");
        if (authOk) {
          setAuth({
            accessToken: keycloak.token,
            refreshToken: keycloak.refreshToken,
            tokenParsed: keycloak.tokenParsed || null,
            idTokenParsed: keycloak.idTokenParsed || null
          });
          try {
            const info = await keycloak.loadUserInfo();
            if (mounted) setUserInfo(info);
          } catch (err) {
            if (mounted) setError(`Failed to load user info: ${String(err)}`);
          }
        }
        setReady(true);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(`IdP init failed: ${String(err)}`);
        setReady(true);
        setInitCheck("error");
        setInitResponse("error");
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__oidcDemo = {
      keycloak,
      auth,
      authCode,
      authState,
      initCheck,
      initResponse,
      arrivalUrl,
      referrer,
      apiResult,
      apiMeta,
      pkceVerifier
    };
  }, [auth, authCode, authState, initCheck, initResponse, arrivalUrl, referrer, apiResult, apiMeta, pkceVerifier]);

  const handleLoginRedirect = () => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem("kc_login_redirect", "1");
      sessionStorage.setItem("kc_login_referrer", window.location.href);
    }
    const loginUrl = keycloak.createLoginUrl({ redirectUri: origin || undefined });
    try {
      const url = new URL(loginUrl);
      const state = url.searchParams.get("state");
      if (state) {
        const stored = localStorage.getItem(`kc-callback-${state}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed?.pkceCodeVerifier) {
            sessionStorage.setItem("kc_pkce_verifier", parsed.pkceCodeVerifier);
            setPkceVerifier(parsed.pkceCodeVerifier);
          }
        }
      }
    } catch {
      // ignore parse errors
    }
    window.location.assign(loginUrl);
  };

  const handleLogout = () => {
    keycloak.logout({ redirectUri: window.location.origin });
  };

  const handleRefresh = async () => {
    try {
      const refreshed = await keycloak.updateToken(0);
      setAuth({
        accessToken: keycloak.token,
        refreshToken: keycloak.refreshToken,
        tokenParsed: keycloak.tokenParsed || null,
        idTokenParsed: keycloak.idTokenParsed || null
      });
      setError(null);
      setNotice(refreshed ? t.refreshUpdated : t.refreshNotNeeded);
      setLastRefreshAt(new Date());
      console.info("[auth] refresh token:", refreshed ? "updated" : "not needed");
    } catch (err) {
      setError(`Token refresh failed: ${String(err)}`);
      setNotice(null);
      console.error("[auth] refresh token failed:", err);
    }
  };

  const handleForceRefresh = async () => {
    try {
      const refreshed = await keycloak.updateToken(-1);
      setAuth({
        accessToken: keycloak.token,
        refreshToken: keycloak.refreshToken,
        tokenParsed: keycloak.tokenParsed || null,
        idTokenParsed: keycloak.idTokenParsed || null
      });
      setError(null);
      setNotice(refreshed ? t.refreshUpdated : t.refreshNotNeeded);
      setLastRefreshAt(new Date());
      console.info("[auth] force refresh:", refreshed ? "updated" : "not needed");
    } catch (err) {
      setError(`Token refresh failed: ${String(err)}`);
      setNotice(null);
      console.error("[auth] force refresh failed:", err);
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleDirectLogin = async (event) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const body = new URLSearchParams({
        grant_type: "password",
        client_id: keycloakClientId,
        username: form.username,
        password: form.password
      });
      const response = await fetch(tokenUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Login failed ${response.status}: ${text || response.statusText}`);
      }
      const data = await response.json();
      setAuth({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        tokenParsed: decodeJwtPayload(data.access_token),
        idTokenParsed: data.id_token ? decodeJwtPayload(data.id_token) : null
      });
      const infoResponse = await fetch(userInfoUrl, {
        headers: { Authorization: `Bearer ${data.access_token}` }
      });
      if (infoResponse.ok) {
        const info = await infoResponse.json();
        setUserInfo(info);
      }
      setApiResult(null);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleStartDeviceFlow = async () => {
    setError(null);
    setDeviceState({
      userCode: null,
      verificationUri: null,
      verificationUriComplete: null,
      deviceCode: null,
      interval: 5,
      expiresAt: null,
      status: "starting"
    });
    try {
      const body = new URLSearchParams({
        client_id: keycloakClientId,
        scope: "openid profile email"
      });
      const response = await fetch(deviceAuthUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Device auth start failed ${response.status}: ${text || response.statusText}`);
      }
      const data = await response.json();
      const expiresAt = Date.now() + data.expires_in * 1000;
      setDeviceState({
        userCode: data.user_code,
        verificationUri: data.verification_uri,
        verificationUriComplete: data.verification_uri_complete,
        deviceCode: data.device_code,
        interval: data.interval || 5,
        expiresAt,
        status: "pending"
      });
    } catch (err) {
      setError(String(err));
      setDeviceState((prev) => ({ ...prev, status: "error" }));
    }
  };

  useEffect(() => {
    if (deviceState.status !== "pending" || !deviceState.deviceCode) return undefined;
    let cancelled = false;
    const intervalMs = (deviceState.interval || 5) * 1000;

    const poll = async () => {
      if (cancelled) return;
      if (deviceState.expiresAt && Date.now() > deviceState.expiresAt) {
        setDeviceState((prev) => ({ ...prev, status: "expired" }));
        return;
      }
      try {
        const body = new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          client_id: keycloakClientId,
          device_code: deviceState.deviceCode
        });
        const response = await fetch(tokenUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded"
          },
          body
        });
        if (response.status === 400) {
          const errData = await response.json();
          if (errData.error === "authorization_pending") {
            return;
          }
          if (errData.error === "slow_down") {
            return;
          }
          if (errData.error === "expired_token") {
            setDeviceState((prev) => ({ ...prev, status: "expired" }));
            return;
          }
          throw new Error(`Device flow error: ${errData.error}`);
        }
        if (!response.ok) {
          const text = await response.text();
          throw new Error(`Device flow error ${response.status}: ${text || response.statusText}`);
        }
        const data = await response.json();
        setAuth({
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          tokenParsed: decodeJwtPayload(data.access_token),
          idTokenParsed: data.id_token ? decodeJwtPayload(data.id_token) : null
        });
        setDeviceState((prev) => ({ ...prev, status: "authorized" }));
        const infoResponse = await fetch(userInfoUrl, {
          headers: { Authorization: `Bearer ${data.access_token}` }
        });
        if (infoResponse.ok) {
          const info = await infoResponse.json();
          setUserInfo(info);
        }
      } catch (err) {
        setError(String(err));
        setDeviceState((prev) => ({ ...prev, status: "error" }));
      }
    };

    const intervalId = setInterval(poll, intervalMs);
    poll();
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [deviceState, keycloakClientId]);

  const handleFetchUser = async () => {
    setApiResult(null);
    setError(null);
    setApiMeta(null);
    try {
      const response = await fetch(`${apiBase}/secure/user`, {
        headers: {
          Authorization: `Bearer ${auth.accessToken}`
        }
      });
      setApiMeta({ status: response.status, ok: response.ok });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`API error ${response.status}: ${text || response.statusText}`);
      }
      const data = await response.json();
      setApiResult(data);
    } catch (err) {
      setError(String(err));
      setApiMeta({ status: "error", ok: false, message: String(err) });
    }
  };

  const steps = stepTexts[lang];
  const loginUrl = ready && origin
    ? keycloak.createLoginUrl({ redirectUri: origin })
    : "not initialized";
  const silentCheckUrl = ready && silentCheckRedirectUri
    ? keycloak.createLoginUrl({ prompt: "none", redirectUri: silentCheckRedirectUri })
    : "not initialized";
  const authEndpoint = `${keycloakUrl}/realms/${keycloakRealm}/protocol/openid-connect/auth`;
  const silentCheckFullUrl = silentCheckRedirectUri
    ? `${authEndpoint}?client_id=${encodeURIComponent(keycloakClientId)}` +
      `&redirect_uri=${encodeURIComponent(silentCheckRedirectUri)}` +
      "&response_type=code&scope=openid&prompt=none"
    : "not initialized";
  const loginFullUrl = origin
    ? `${authEndpoint}?client_id=${encodeURIComponent(keycloakClientId)}` +
      `&redirect_uri=${encodeURIComponent(origin)}` +
      "&response_type=code&scope=openid&code_challenge=...&code_challenge_method=S256"
    : "not initialized";

  const handleCopy = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(t.copied);
      setError(null);
    } catch (err) {
      setError(`Copy failed: ${String(err)}`);
    }
  };
  const stepDetails = [
    {
      expected: null,
      actual: {
        request: formatUrlForDisplay(silentCheckUrl),
        response: `authOk=${initCheck}, initResponse=${initResponse}`,
        requestLabel: "JS func GET",
        copyRequest: silentCheckFullUrl !== "not initialized" ? `curl -i "${silentCheckFullUrl}"` : "",
        note: t.noteInitSaved,
        fullWidth: true
      },
    },
    {
      expected: null,
      actual: {
        request: formatUrlForDisplay(loginUrl),
        response: effectiveAuthCode
          ? `code=${effectiveAuthCode}&state=${effectiveAuthState ?? "-"}`
          : t.noRedirectYet,
        requestLabel: "Browser Redirect Request (GET)",
        copyRequest: loginUrl !== "not initialized" ? `curl -i "${loginUrl}"` : "",
        note: t.noteNoSave,
        fullWidth: true
      },
    },
    {
      sample: {
        requestLabel: "Sample",
        request:
          "POST http://localhost:8080/realms/gkrealm/login-actions/authenticate" +
          "?session_code=3Hb20yQTjC4lS2hEngk-T1_cHJLwgsW3KnkZuPPVkiw" +
          "&execution=c3bf6864-494f-49e7-ac54-feb61b0353b4" +
          "&client_id=oaoth-test-client" +
          "&tab_id=BCEUeypr4CQ" +
          "&client_data=eyJydSI6Imh0dHA6Ly9sb2NhbGhvc3Q6NTE3My8iLCJydCI6ImNvZGUiLCJybSI6ImZyYWdtZW50Iiwic3QiOiI1MjUxN2E1My1jM2U4LTQ4MmMtODBiMS1mZjQzNTJkOThjMzUifQ",
        response:
          "HTTP/1.1 302 Found\n" +
          "Location: http://localhost:5173/#state=52517a53-c3e8-482c-80b1-ff4352d98c35" +
          "&session_state=7a50abf3-b8f5-46ef-aa81-dcb63a5b8d57" +
          "&iss=http%3A%2F%2Flocalhost%3A8080%2Frealms%2Fgkrealm" +
          "&code=a825e798-ef9b-4bb1-b930-e5dd31bb7cf2.7a50abf3-b8f5-46ef-aa81-dcb63a5b8d57.649e0779-784d-428e-9a5d-00b622900be2"
      },
      expected: null,
      actual: {
        request: arrivalHasCodeParam
          ? "/login-actions/authenticate (IdP (Keycloak) form)"
          : noRedirectMessage,
        response: arrivalHasCodeParam
          ? effectiveAuthCode
            ? `302 -> ${origin || "<app-origin>"}?code=${effectiveAuthCode}&state=${effectiveAuthState ?? "-"}; returned by arrivalUrl: ${arrivalUrl || currentUrl || "<current-url>"}; referrer: ${referrer || "<none>"}`
            : `returned by arrivalUrl: ${arrivalUrl || currentUrl || "<current-url>"}; referrer: ${referrer || "<none>"}`
          : noRedirectMessage,
        requestLabel: "Browser POST Request",
        copyRequest: "",
        copyResponse: arrivalHasCodeParam
          ? effectiveAuthCode
            ? `${origin || "<app-origin>"}?code=${effectiveAuthCode}&state=${effectiveAuthState ?? "-"}`
            : `${arrivalUrl || currentUrl || "<current-url>"}`
          : "",
        note: arrivalHasCodeParam ? t.noteAuthCodeSaved : t.noteNoSave,
        fullWidth: true
      },
    },
    {
      expected: null,
      actual: {
        request: arrivalHasCodeParam ? `${tokenUrl}` : null,
        response: auth.accessToken
          ? formatJson({
              access_token: maskTokenShort(auth.accessToken),
              id_token: maskTokenShort(keycloak.idToken ?? ""),
              refresh_token: maskTokenShort(auth.refreshToken),
              token_type: "Bearer",
              expires_in: auth.tokenParsed?.exp ? auth.tokenParsed.exp - Math.floor(Date.now() / 1000) : 3600
            })
          : t.noResponseYet,
        requestLabel: "JS func POST",
        headers: arrivalHasCodeParam ? "Content-Type: application/x-www-form-urlencoded" : null,
        body: arrivalHasCodeParam
          ? `grant_type=authorization_code&client_id=${keycloakClientId}&code=${effectiveAuthCode || "<code>"}&redirect_uri=${redirectUri}&code_verifier=${pkceVerifierDisplay}`
          : null,
        copyRequest: arrivalHasCodeParam
          ? `curl -i -X POST "${tokenUrl}" -H "Content-Type: application/x-www-form-urlencoded" ` +
            `-d "grant_type=authorization_code&client_id=${keycloakClientId}&code=${codeEncoded}&redirect_uri=${redirectUriEncoded}&code_verifier=${verifierEncoded}"`
          : null,
        note: auth.accessToken ? t.noteTokensSaved : t.noteNoSave
      },
    },
    {
      expected: null,
      actual: {
        request: `${apiBase}/secure/user`,
        response: apiMeta?.ok
          ? `status=${apiMeta.status} body=${formatJsonInline(apiResult)}`
          : apiMeta
            ? `status=${apiMeta.status} error=${apiMeta.message ?? "request failed"}`
            : "not requested",
        requestLabel: "JS func GET",
        headers: `Authorization: Bearer ${maskTokenShort(auth.accessToken)}`,
        copyRequest: auth.accessToken
          ? `curl -i -H "Authorization: Bearer ${auth.accessToken}" "${apiBase}/secure/user"`
          : `curl -i -H "Authorization: Bearer <access_token>" "${apiBase}/secure/user"`,
        note: apiMeta ? t.noteApiSaved : t.noteNoSave
      },
    },
    {
      expected: null,
      actual: {
        request: `${keycloakUrl}/realms/${keycloakRealm}/protocol/openid-connect/certs`,
        response: "JWK fetched and cached in backend logs",
        requestLabel: "Backend GET",
        copyRequest: `curl -i "${keycloakUrl}/realms/${keycloakRealm}/protocol/openid-connect/certs"`,
        note: t.noteJwksSaved
      },
    }
  ];

  return (
    <div className="page">
      <div className="topbar">
        <p className="eyebrow">OAuth2 + OIDC Demo</p>
        <div className="lang-toggle">
          <button className={`btn small ${lang === "ru" ? "primary" : ""}`} onClick={() => setLang("ru")}>
            {t.langRu}
          </button>
          <button className={`btn small ${lang === "en" ? "primary" : ""}`} onClick={() => setLang("en")}>
            {t.langEn}
          </button>
        </div>
      </div>

      <header className="hero">
        <div>
          <h1 className="hero-title">
            React SPA + IdP
            <span className="hero-subtitle-inline">(Identity Provider/Keycloak)</span>
          </h1>
          <p className="subtitle">{t.subtitle}</p>
        </div>
        <div className="status-wrap">
          <div className="status-card">
            <div className="status-split">
              <div className="status-section">
                <div className="status-section-title">{t.runtimeTitle}</div>
                <div className="status-row">
                  <span>{t.status}</span>
                  <strong>{authenticated ? t.authorized : t.unauthorized}</strong>
                </div>
                <div className="status-row">
                  <span>{t.expires}</span>
                  <strong className="status-value-small">{formatEpochSecondsMsk(auth.tokenParsed?.exp)}</strong>
                </div>
                <div className="status-row">
                  <span>{t.authCodeLabel}</span>
                  <strong>{authCode || "-"}</strong>
                </div>
                <div className="status-row">
                  <span>{t.accessTokenLabel}</span>
                  <strong>{maskTokenShort(auth.accessToken)}</strong>
                </div>
                <div className="status-row">
                  <span>{t.refreshTokenLabel}</span>
                  <strong>{maskTokenShort(auth.refreshToken)}</strong>
                </div>
              </div>
              <div className="status-section">
                <div className="status-section-title">{t.settingsTitle}</div>
                <div className="status-row">
                  <span>{t.idpUrl}</span>
                  <strong>{keycloakUrl}</strong>
                </div>
                <div className="status-row">
                  <span>{t.realm}</span>
                  <strong>{keycloakRealm}</strong>
                </div>
                <div className="status-row">
                  <span>{t.client}</span>
                  <strong>{keycloakClientId}</strong>
                </div>
                <div className="status-row">
                  <span>{t.spaOrigin}</span>
                  <strong>{origin || "-"}</strong>
                </div>
                <div className="status-row">
                  <span>{t.apiBaseLabel}</span>
                  <strong>{apiBase}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <details className="panel extra-panel">
        <summary className="panel-header">
          <h2>{t.extraTitle}</h2>
          <span className="pill">collapsed</span>
        </summary>
        <div className="panel-body">
          <div className="status-section">
            <div className="status-row">
              <span>{t.initCheck}</span>
              <strong>
                {initCheck === "auth" && t.initAuth}
                {initCheck === "anon" && t.initAnon}
                {initCheck === "error" && t.initError}
                {initCheck === "pending" && "..."}
              </strong>
            </div>
            <div className="status-row">
              <span>{t.initResponse}</span>
              <strong>{initResponse}</strong>
            </div>
            <div className="status-row">
              <span>{t.apiStatusLabel}</span>
              <strong>{apiMeta?.status ?? "-"}</strong>
            </div>
            <div className="status-row">
              <span>{t.authUrl}</span>
              <strong>{authEndpoint}</strong>
            </div>
            <div className="status-row">
              <span>{t.tokenUrlLabel}</span>
              <strong>{tokenUrl}</strong>
            </div>
            <div className="status-row">
              <span>{t.userInfoUrlLabel}</span>
              <strong>{userInfoUrl}</strong>
            </div>
            <div className="status-row">
              <span>{t.deviceUrlLabel}</span>
              <strong>{deviceAuthUrl}</strong>
            </div>
            <div className="status-row">
              <span>{t.silentCheckUrlLabel}</span>
              <strong>{silentCheckRedirectUri || "-"}</strong>
            </div>
          </div>
        </div>
      </details>

      <section className="flow-tabs">
        {Object.entries(flows).map(([key, label]) => (
          <button key={key} className={`tab ${activeFlow === key ? "active" : ""}`} onClick={() => setActiveFlow(key)}>
            {label[lang]}
          </button>
        ))}
      </section>

      <section className="flow-panel">
        {activeFlow === "standard" && (
          <div className="panel">
            <div className="panel-header">
              <h2>{t.standardTitle}</h2>
              <span className="pill">{t.standardBadge}</span>
            </div>
            <div className="panel-body">
              <p className="muted">{t.standardDesc}</p>
              <div className="flow-steps">
                {steps.map((step, idx) => {
                  const expected = stepDetails[idx]?.expected;
                  const actual = stepDetails[idx]?.actual;
                  const sample = stepDetails[idx]?.sample;
                  const display = stepDetails[idx]?.display ?? "both";
                  const showExpected = expected && display != "actual";
                  const showActual = actual && display != "expected";
                  const hasExpectedResponse = expected?.response !== undefined && expected?.response !== null && expected?.response !== "";
                  const hasActualResponse = actual?.response !== undefined && actual?.response !== null && actual?.response !== "";
                  return (
                    <li key={step} className="flow-step">
                      {idx === 0 && (
                        <div className="flow-step-actions">
                          <div className="actions one-line">
                            <button
                              className="btn primary"
                              onClick={handleLoginRedirect}
                              disabled={!ready || authenticated}
                            >
                              {t.loginKeycloak}
                            </button>
                            <button
                              className="btn primary"
                              onClick={handleRefresh}
                              disabled={!authenticated}
                            >
                              {t.refreshToken}
                            </button>
                            <button
                              className="btn primary"
                              onClick={handleForceRefresh}
                              disabled={!authenticated}
                            >
                              {t.forceRefresh}
                            </button>
                            <button
                              className="btn primary"
                              onClick={handleLogout}
                              disabled={!authenticated}
                            >
                              {t.logout}
                            </button>
                          </div>
                          {lastRefreshAt && (
                            <p className="muted refresh-time">
                              {t.lastRefresh}: {lastRefreshAt.toLocaleString()}
                            </p>
                          )}
                        </div>
                      )}
                      <div className="flow-step-title">{step}</div>
                      <div className="flow-step-meta">
                        {sample && (
                          <div className="flow-step-block full-width">
                            <div className="flow-step-block-title">{sample.requestLabel}</div>
                            <div className="flow-step-request">
                              <div className="flow-step-request-header">
                                <span className="flow-step-request-label">{t.requestLabel}</span>
                              </div>
                              <code className="flow-step-request-body">{sample.request}</code>
                            </div>
                            <div className="flow-step-request">
                              <div className="flow-step-request-header">
                                <span className="flow-step-request-label">{t.responseLabel}</span>
                              </div>
                              <code className="flow-step-request-body">{sample.response}</code>
                            </div>
                          </div>
                        )}
                        {showExpected && (
                          <div className={`flow-step-block ${!showActual || idx === 0 ? "full-width" : ""}`.trim()}>
                            <div className="flow-step-block-title">{t.expectedLabel}</div>
                            <div className="flow-step-request">
                              <div className="flow-step-request-header">
                                <span className="flow-step-request-label">
                                  {expected?.requestLabel ?? t.requestLabel}
                                </span>
                                {expected?.copyRequest && (
                                  <button
                                    className="btn tiny copy-btn"
                                    type="button"
                                    aria-label={t.copyRequest}
                                    onClick={() => handleCopy(expected?.copyRequest)}
                                  >
                                    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                                      <path
                                        d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10V1Zm3 4H10a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H10V7h9v14Z"
                                        fill="currentColor"
                                      />
                                    </svg>
                                  </button>
                                )}
                              </div>
                              <code className="flow-step-request-body">
                                {expected?.request ?? "-"}
                              </code>
                            </div>
                            {expected?.headers && (
                              <div className="flow-step-line">
                                <span>{t.headersLabel}:</span>
                                <code>{expected?.headers}</code>
                              </div>
                            )}
                            {expected?.body && (
                              <div className="flow-step-line">
                                <span>{t.bodyLabel}:</span>
                                <code>{expected?.body}</code>
                              </div>
                            )}
                            {hasExpectedResponse && (
                              isLongText(expected?.response) ? (
                                <div className="flow-step-request">
                                  <div className="flow-step-request-header">
                                    <span className="flow-step-request-label">{t.responseLabel}</span>
                                  </div>
                                  <code className="flow-step-request-body">
                                    {expected?.response ?? "-"}
                                  </code>
                                  {expected?.copyResponse && (
                                    <div className="flow-step-response-actions">
                                      <button
                                        className="btn tiny copy-btn"
                                        type="button"
                                        aria-label={t.copyRequest}
                                        onClick={() => handleCopy(expected?.copyResponse)}
                                      >
                                        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                                          <path
                                            d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10V1Zm3 4H10a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H10V7h9v14Z"
                                            fill="currentColor"
                                          />
                                        </svg>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="flow-step-line">
                                  <span>{t.responseLabel}:</span>
                                  <code>{expected?.response ?? "-"}</code>
                                  {expected?.copyResponse && (
                                    <button
                                      className="btn tiny copy-btn"
                                      type="button"
                                      aria-label={t.copyRequest}
                                      onClick={() => handleCopy(expected?.copyResponse)}
                                    >
                                      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                                        <path
                                          d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10V1Zm3 4H10a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H10V7h9v14Z"
                                          fill="currentColor"
                                        />
                                      </svg>
                                    </button>
                                  )}
                                </div>
                              )
                            )}
                          </div>
                        )}
                        {showActual && (
                          <>
                            <div className={`flow-step-block ${!showExpected || actual?.fullWidth ? "full-width" : ""}`.trim()}>
                            <div className="flow-step-block-title">{t.actualLabel}</div>
                            <div className="flow-step-request">
                              <div className="flow-step-request-header">
                                <span className="flow-step-request-label">
                                  {actual?.requestLabel ?? t.requestLabel}
                                </span>
                                {actual?.copyRequest && (
                                  <button
                                    className="btn tiny copy-btn"
                                    type="button"
                                    aria-label={t.copyRequest}
                                    onClick={() => handleCopy(actual?.copyRequest)}
                                  >
                                    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                                      <path
                                        d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10V1Zm3 4H10a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H10V7h9v14Z"
                                        fill="currentColor"
                                      />
                                    </svg>
                                  </button>
                                )}
                              </div>
                              <code className="flow-step-request-body">
                                {actual?.request ?? "-"}
                              </code>
                            </div>
                            {actual?.headers && (
                              <div className="flow-step-line">
                                <span>{t.headersLabel}:</span>
                                <code>{actual?.headers}</code>
                              </div>
                            )}
                            {actual?.body && (
                              <div className="flow-step-line">
                                <span>{t.bodyLabel}:</span>
                                <code>{actual?.body}</code>
                              </div>
                            )}
                            {hasActualResponse && (
                              isLongText(actual?.response) ? (
                                <div className="flow-step-request">
                                  <div className="flow-step-request-header">
                                    <span className="flow-step-request-label">{t.responseLabel}</span>
                                  </div>
                                  <code className="flow-step-request-body">
                                    {actual?.response ?? "-"}
                                  </code>
                                  {actual?.copyResponse && (
                                    <div className="flow-step-response-actions">
                                      <button
                                        className="btn tiny copy-btn"
                                        type="button"
                                        aria-label={t.copyRequest}
                                        onClick={() => handleCopy(actual?.copyResponse)}
                                      >
                                        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                                          <path
                                            d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10V1Zm3 4H10a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H10V7h9v14Z"
                                            fill="currentColor"
                                          />
                                        </svg>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="flow-step-line">
                                  <span>{t.responseLabel}:</span>
                                  <code>{actual?.response ?? "-"}</code>
                                  {actual?.copyResponse && (
                                    <button
                                      className="btn tiny copy-btn"
                                      type="button"
                                      aria-label={t.copyRequest}
                                      onClick={() => handleCopy(actual?.copyResponse)}
                                    >
                                      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                                        <path
                                          d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10V1Zm3 4H10a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H10V7h9v14Z"
                                          fill="currentColor"
                                        />
                                      </svg>
                                    </button>
                                  )}
                                </div>
                              )
                            )}
                            {actual?.note && (
                              <div className="flow-step-line">
                                <span>{t.savedLabel}:</span>
                                <code>{actual.note}</code>
                              </div>
                            )}
                          </div>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeFlow === "direct" && (
          <div className="panel">
            <div className="panel-header">
              <h2>{t.directTitle}</h2>
              <span className="pill">{t.directBadge}</span>
            </div>
            <div className="panel-body">
              <p className="muted">{t.directDesc}</p>
              <form className="login-form" onSubmit={handleDirectLogin}>
                <label>
                  {t.username}
                  <input
                    name="username"
                    value={form.username}
                    onChange={handleChange}
                    placeholder="testuser"
                    autoComplete="username"
                    required
                  />
                </label>
                <label>
                  {t.password}
                  <input
                    name="password"
                    type="password"
                    value={form.password}
                    onChange={handleChange}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <button className="btn primary" type="submit" disabled={loading}>
                  {loading ? t.loginLoading : t.login}
                </button>
              </form>
            </div>
          </div>
        )}

        {activeFlow === "device" && (
          <div className="panel">
            <div className="panel-header">
              <h2>{t.deviceTitle}</h2>
              <span className="pill">{t.deviceBadge}</span>
            </div>
            <div className="panel-body">
              <p className="muted">{t.deviceDesc}</p>
              <div className="actions">
                <button className="btn primary" onClick={handleStartDeviceFlow}>
                  {t.startDevice}
                </button>
              </div>
              {deviceState.userCode && (
                <div className="device-box">
                  <div>
                    <strong>{t.code}:</strong> {deviceState.userCode}
                  </div>
                  <div>
                    <strong>{t.url}:</strong> {deviceState.verificationUri}
                  </div>
                  {deviceState.verificationUriComplete && (
                    <div>
                      <strong>{t.urlComplete}:</strong> {deviceState.verificationUriComplete}
                    </div>
                  )}
                  <div>
                    <strong>{t.statusLabel}:</strong> {deviceState.status}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="grid">
        <div className="panel">
          <div className="panel-header">
            <h2>{t.claimsAccess}</h2>
            <span className="pill">JWT</span>
          </div>
          <div className="panel-body">
            {auth.tokenParsed ? <pre>{formatJson(auth.tokenParsed)}</pre> : <p className="muted">{t.noToken}</p>}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>{t.claimsId}</h2>
            <span className="pill">OIDC</span>
          </div>
          <div className="panel-body">
            {auth.idTokenParsed ? <pre>{formatJson(auth.idTokenParsed)}</pre> : <p className="muted">{t.noToken}</p>}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>{t.userInfo}</h2>
            <span className="pill">/userinfo</span>
          </div>
          <div className="panel-body">
            {userInfo ? <pre>{formatJson(userInfo)}</pre> : <p className="muted">{t.noData}</p>}
          </div>
        </div>
      </section>

      <section className="grid">
        <div className="panel">
          <div className="panel-header">
            <h2>{t.roleTitle}</h2>
            <span className="pill">{t.roleBadge}</span>
          </div>
          <div className="panel-body">
            {roles.length ? (
              <div className="role-list">
                {roles.map((role) => (
                  <span key={role} className="role-chip">
                    {role}
                  </span>
                ))}
              </div>
            ) : (
              <p className="muted">{t.rolesEmpty}</p>
            )}
            <div className="actions">
              <button className="btn" disabled={!roles.includes("admin")}>
                {t.adminAction}
              </button>
              <button className="btn" disabled={!roles.includes("user") && !roles.includes("default-roles-gkrealm")}>
                {t.userAction}
              </button>
              <button className="btn" disabled={!roles.includes("offline_access")}>
                {t.offlineAction}
              </button>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>{t.backendTitle}</h2>
            <button className="btn small" onClick={handleFetchUser} disabled={!authenticated}>
              {t.fetchData}
            </button>
          </div>
          <div className="panel-body">
            {apiResult ? <pre>{formatJson(apiResult)}</pre> : <p className="muted">{t.backendHint}</p>}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>{t.tokenSummary}</h2>
            <span className="pill">{t.summaryBadge}</span>
          </div>
          <div className="panel-body">
            {tokenSummary ? <pre>{formatJson(tokenSummary)}</pre> : <p className="muted">{t.noToken}</p>}
          </div>
        </div>
      </section>

      {notice && !error && (
        <div className="notice">
          {notice}
        </div>
      )}
      {error && (
        <div className="error">
          <strong>{t.error}:</strong> {error}
        </div>
      )}
    </div>
  );
}
