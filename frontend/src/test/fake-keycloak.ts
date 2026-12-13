import { vi } from 'vitest'

/**
 * Stand-in for the keycloak-js instance in `@/keycloak`, so unit tests never
 * talk to a Keycloak server. `src/test/setup.ts` replaces the real module with
 * this one for every test file.
 *
 * Only the parts the app uses are faked: the access token, its parsed claims,
 * token refresh, login and logout.
 */
export const fakeKeycloak = {
  token: undefined as string | undefined,
  tokenParsed: undefined as
    { preferred_username?: string; realm_access?: { roles: string[] } } | undefined,
  updateToken: vi.fn<(minValidity?: number) => Promise<boolean>>(async () => false),
  logout: vi.fn<(options?: { redirectUri?: string }) => Promise<void>>(async () => {}),
  login: vi.fn<() => Promise<void>>(async () => {}),
}

/**
 * Simulates a logged-in user: sets the token and the claims the app reads.
 * Call it before creating the session store, because the store reads the roles
 * from the token once.
 */
export function loginAs(username: string, roles: string[]) {
  fakeKeycloak.token = `token-of-${username}`
  fakeKeycloak.tokenParsed = { preferred_username: username, realm_access: { roles } }
}

/** Resets the fake to "Anna with role USER" and clears the recorded calls. */
export function resetFakeKeycloak() {
  loginAs('anna', ['USER'])
  fakeKeycloak.updateToken.mockReset().mockResolvedValue(false)
  fakeKeycloak.logout.mockReset().mockResolvedValue(undefined)
  fakeKeycloak.login.mockReset().mockResolvedValue(undefined)
}
