import { toast } from 'sonner'
import { ApiError } from './api'
import { reportError } from './observability'

/**
 * Unified client error handling for the fetch-based API client and
 * Supabase errors. (The old axios-only path was dead code: nothing in the
 * app issues axios requests.)
 */
export function errorStatus(error: unknown): number | null {
  if (error instanceof ApiError) return error.status
  if (
    error &&
    typeof error === 'object' &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number'
  ) {
    return (error as { status: number }).status
  }
  return null
}

export function handleServerError(error: unknown) {
  reportError(error, { source: 'mutation' })

  const status = errorStatus(error)
  let errMsg = 'Something went wrong!'
  if (status === 0) {
    errMsg = 'This service is not available right now. Please try again later.'
  } else if (status === 204) {
    errMsg = 'No content.'
  } else if (status === 401) {
    errMsg = 'Session expired!'
  } else if (status === 403) {
    errMsg = 'You do not have permission to do that.'
  } else if (status !== null && status >= 500) {
    errMsg = 'Internal Server Error!'
  }

  toast.error(errMsg)
}
