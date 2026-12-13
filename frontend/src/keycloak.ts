import Keycloak from 'keycloak-js'

/**
 * The app's one keycloak-js instance. It runs the login (Authorization Code flow
 * with PKCE, started in main.ts), holds the tokens in memory and refreshes them.
 * Server, realm and client come from .env (VITE_KEYCLOAK_*); the comments show the local defaults.
 */
export const keycloak = new Keycloak({
  url: import.meta.env.VITE_KEYCLOAK_URL, // http://localhost:8081
  realm: import.meta.env.VITE_KEYCLOAK_REALM, // music
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID, // music-frontend
})
