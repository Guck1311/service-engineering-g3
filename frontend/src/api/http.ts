import axios from 'axios'
import { ApiError } from './api-error'
import { keycloak } from '../keycloak'

/**
 * The one configured axios instance of the app. Services use it instead of
 * calling `fetch` or `axios` directly, so base URL, headers and error handling
 * are defined in exactly one place.
 */
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  // The backend on Render's free plan sleeps when idle and needs ~30-50 s to wake up.
  timeout: 60_000,
  headers: { Accept: 'application/json' },
})

// --- Interceptors ------------------------------------------------------------

/**
 * Request interceptor: runs before every request, refreshes the Keycloak token
 * if it expires within 30 s and adds the Bearer header.
 */
http.interceptors.request.use(async (config) => {
  await keycloak.updateToken(30)
  config.headers.set('Authorization', `Bearer ${keycloak.token}`)
  return config
})

/**
 * Response interceptor: successful responses pass through unchanged, every
 * failure is converted into an ApiError. Callers can rely on `catch (e)` always
 * receiving an ApiError.
 */
http.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(ApiError.from(error)),
)
