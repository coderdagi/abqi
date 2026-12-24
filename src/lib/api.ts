/**
 * Thin fetch client for the Abqi API (server/ — `pnpm server`).
 *
 * Every call is best-effort: pages keep their seed data from `@/lib/db`
 * (React Query `initialData`) when the API is unreachable, so the UI works
 * with or without the backend running.
 *
 * Auth calls live in `@/lib/api-auth` (they must surface errors honestly,
 * never fall back to seed data). Both honour `VITE_API_BASE_URL`.
 */
import { API_BASE_URL } from './api-auth'

const BASE = `${API_BASE_URL}/api`

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown
): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    throw new ApiError(res.status, `${method} ${path} → ${res.status}`)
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
 * React Query options that render seed data instantly, then swap in live
 * API data — and silently keep the seed if the API is down.
 */
export function liveQueryOptions<T>(
  queryKey: unknown[],
  path: string,
  seed: T
) {
  return {
    queryKey: [...queryKey, path],
    queryFn: () => apiGet<T>(path),
    initialData: seed,
    initialDataUpdatedAt: 0,
    retry: false as const,
    staleTime: 30_000,
  }
}
