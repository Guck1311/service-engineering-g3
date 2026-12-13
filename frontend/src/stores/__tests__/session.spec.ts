import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/api-error'
import type { User } from '@/api/types'
import { usersService } from '@/services/users.service'
import { fakeKeycloak, loginAs } from '@/test/fake-keycloak'
import { useSessionStore } from '../session'

// Replace the service module with a fake: the store is tested without HTTP.
vi.mock('@/services/users.service') // automock: every function becomes a vi.fn()

const ANNA: User = { id: 2, name: 'anna', role: 'USER' }

beforeEach(() => {
  // A fresh Pinia per test, so no state leaks between tests.
  setActivePinia(createPinia())
  vi.mocked(usersService.me).mockReset().mockResolvedValue(ANNA)
})

describe('session store', () => {
  it('loads the backend user that belongs to the Keycloak login', async () => {
    const session = useSessionStore()
    expect(session.currentUser).toBeNull() // not loaded yet
    expect(session.currentUserId).toBeNull()

    await session.ensureLoaded()

    expect(usersService.me).toHaveBeenCalledTimes(1)
    expect(session.currentUser).toEqual(ANNA)
    expect(session.currentUserId).toBe(2)
  })

  it('takes the username and the roles from the access token', () => {
    loginAs('ben', ['USER', 'offline_access'])
    const session = useSessionStore()

    expect(session.username).toBe('ben')
    expect(session.roles).toEqual(['USER', 'offline_access'])
    expect(session.isAdmin).toBe(false)
  })

  it('is admin only with the ADMIN realm role', () => {
    loginAs('admin', ['ADMIN'])
    expect(useSessionStore().isAdmin).toBe(true)
  })

  it('has no roles when the token carries none', () => {
    fakeKeycloak.tokenParsed = { preferred_username: 'guest' }
    const session = useSessionStore()

    expect(session.roles).toEqual([])
    expect(session.isAdmin).toBe(false)
  })

  it('loads the user only once', async () => {
    const session = useSessionStore()
    await Promise.all([session.ensureLoaded(), session.ensureLoaded()])
    await session.ensureLoaded()
    expect(usersService.me).toHaveBeenCalledTimes(1)
  })

  it('keeps the error and allows a retry when the backend is down', async () => {
    vi.mocked(usersService.me).mockRejectedValueOnce(
      new ApiError('The server cannot be reached.', 'network'),
    )
    const session = useSessionStore()

    await session.ensureLoaded()
    expect(session.error?.kind).toBe('network')
    expect(session.currentUser).toBeNull()

    await session.ensureLoaded() // retry
    expect(session.error).toBeNull()
    expect(session.currentUser).toEqual(ANNA)
  })

  it('logs out through Keycloak and returns to the app', async () => {
    await useSessionStore().logout()

    expect(fakeKeycloak.logout).toHaveBeenCalledWith({ redirectUri: window.location.origin })
  })
})
