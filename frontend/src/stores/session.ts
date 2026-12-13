import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { ApiError } from '@/api/api-error'
import type { User } from '@/api/types'
import { usersService } from '@/services/users.service'
import { keycloak } from '@/keycloak'

/**
 * Who is using the app. Login is handled by Keycloak; this store holds the
 * matching backend user and the roles from the access token.
 */
export const useSessionStore = defineStore('session', () => {
  // --- state ---
  const currentUser = ref<User | null>(null)
  const error = shallowRef<ApiError | null>(null)

  // --- getters ---
  const currentUserId = computed(() => currentUser.value?.id ?? null)
  const roles = computed<string[]>(() => keycloak.tokenParsed?.realm_access?.roles ?? [])
  const isAdmin = computed(() => roles.value.includes('ADMIN'))
  const username = computed<string | undefined>(() => keycloak.tokenParsed?.preferred_username)

  // --- actions ---

  /** Loads the backend user belonging to the logged-in Keycloak user. */
  async function loadCurrentUser(): Promise<void> {
    try {
      currentUser.value = await usersService.me()
      error.value = null
    } catch (e) {
      error.value = ApiError.from(e)
    }
  }

  let loaded: Promise<void> | null = null

  /** Loads the user once; later calls reuse the same promise (e.g. from the router guard). */
  function ensureLoaded(): Promise<void> {
    loaded ??= loadCurrentUser().then(() => {
      if (error.value) loaded = null // allow a retry after a failure
    })
    return loaded
  }

  function logout() {
    return keycloak.logout({ redirectUri: window.location.origin })
  }

  return {
    currentUser,
    currentUserId,
    isAdmin,
    username,
    roles,
    error,
    loadCurrentUser,
    ensureLoaded,
    logout,
  }
})
