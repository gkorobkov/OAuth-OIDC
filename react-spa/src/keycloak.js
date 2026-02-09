import Keycloak from "keycloak-js";

const keycloak = new Keycloak({
  url: import.meta.env.VITE_KEYCLOAK_URL || "http://localhost:8080",
  realm: import.meta.env.VITE_KEYCLOAK_REALM || "gkrealm",
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID || "oaoth-test-client"
});

export default keycloak;
