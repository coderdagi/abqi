import { describe, expect, it } from 'vitest'
import { functionErrorMessage } from './impersonation'

describe('functionErrorMessage', () => {
  it('reads the server JSON body off FunctionsHttpError.context', async () => {
    const error = {
      message: 'Edge Function returned a non-2xx status code',
      context: new Response(
        JSON.stringify({ error: 'Owner only', code: 'owner_only' }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      ),
    }
    await expect(
      functionErrorMessage(error, null, 'fallback')
    ).resolves.toBe('Owner only')
  })
  it('maps gateway UNAUTHORIZED codes to a friendly message', async () => {
    const error = {
      message: 'Edge Function returned a non-2xx status code',
      context: new Response(
        JSON.stringify({
          code: 'UNAUTHORIZED_NO_AUTH_HEADER',
          message: 'Missing authorization header',
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      ),
    }
    await expect(
      functionErrorMessage(error, null, 'fallback')
    ).resolves.toBe('Sign in required')
  })
  it('prefers data.error and never shows the generic message', async () => {
    await expect(
      functionErrorMessage(
        new Error('Edge Function returned a non-2xx status code'),
        { error: 'User not found' },
        'fallback'
      )
    ).resolves.toBe('User not found')
    await expect(
      functionErrorMessage(
        new Error('Edge Function returned a non-2xx status code'),
        null,
        'fallback'
      )
    ).resolves.toBe('fallback')
  })
})
