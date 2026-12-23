/**
 * Thin fetch client for the optional Express API (`server/`).
 *
 * Production topology is Vercel + Supabase (see runtime-config.ts): this
 * API is only reachable when `VITE_API_BASE_URL` points at a deployment of
 * `server/` (or in local dev, via the Vite `/api` proxy). When it is not
 * configured, calls fail fast with `ApiError(0, 'api_not_configured')` so
 * screens can show an honest unavailable state — they must never silently
 * fall back to seed data outside explicit demo mode.
 */
import { API_BASE_URL, DEMO_MODE } from './runtime-config'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const API_CONFIGURED = API_BASE_URL !== null

async function request<T>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(0, 'api_not_configured')
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    throw new ApiError(res.status, `${method} ${path} \u2192 ${res.status}`)
  }
  return (await res.json()) as T
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path)
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, 'POST', body)
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, 'PATCH', body)
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, 'PUT', body)
}

export function apiDelete<T>(path: string): Promise<T> {
  return request<T>(path, 'DELETE')
}

/**
 * React Query options for an API read. Seed data is only used as
 * `initialData` in explicit demo mode; in production the query starts
 * empty and surfaces its real error state when the API is unavailable.
 */
export function liveQueryOptions<T>(queryKey: unknown[], path: string, seed: T) {
  return {
    queryKey: [...queryKey, path],
    queryFn: () => apiGet<T>(path),
    initialData: DEMO_MODE ? seed : undefined,
    initialDataUpdatedAt: 0,
    retry: false as const,
    staleTime: 30_000,
  }
}
