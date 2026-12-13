import { beforeEach, vi } from 'vitest'
import { resetFakeKeycloak } from './fake-keycloak'

// Runs before every test file (see vitest.config.ts): replaces the real
// keycloak-js instance with a fake, so no test needs a Keycloak server.
vi.mock('@/keycloak', async () => ({
  keycloak: (await import('./fake-keycloak')).fakeKeycloak,
}))

// Every test starts logged in as Anna (role USER) unless it calls loginAs().
beforeEach(() => {
  resetFakeKeycloak()
})
