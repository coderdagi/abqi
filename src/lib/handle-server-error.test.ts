import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './api'
import { errorStatus, handleServerError } from './handle-server-error'

const toastError = vi.hoisted(() => vi.fn())

vi.mock('sonner', () => ({
  toast: {
    error: toastError,
  },
}))

beforeEach(() => {
  vi.mocked(toastError).mockClear()
})

describe('handleServerError', () => {
  it('shows a generic message when the error is not recognised', () => {
    handleServerError(new Error('network'))
    expect(toastError).toHaveBeenCalledWith('Something went wrong!')
  })

  it('maps status 204 to the no-content message', () => {
    handleServerError({ status: 204 })
    expect(toastError).toHaveBeenCalledWith('No content.')
  })

  it('maps an unconfigured API (status 0) to an honest unavailable message', () => {
    handleServerError(new ApiError(0, 'api_not_configured'))
    expect(toastError).toHaveBeenCalledWith(
      'This service is not available right now. Please try again later.'
    )
  })

  it('maps 401/403/5xx ApiErrors to specific messages', () => {
    handleServerError(new ApiError(401, 'x'))
    expect(toastError).toHaveBeenCalledWith('Session expired!')
    handleServerError(new ApiError(403, 'x'))
    expect(toastError).toHaveBeenCalledWith(
      'You do not have permission to do that.'
    )
    handleServerError(new ApiError(500, 'x'))
    expect(toastError).toHaveBeenCalledWith('Internal Server Error!')
  })

  it('errorStatus reads ApiError and plain status objects only', () => {
    expect(errorStatus(new ApiError(418, 'x'))).toBe(418)
    expect(errorStatus({ status: 404 })).toBe(404)
    expect(errorStatus(new Error('x'))).toBeNull()
    expect(errorStatus(null)).toBeNull()
  })
})
