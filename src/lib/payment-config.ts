/**
 * Manual payment destinations, configured per deployment.
 *
 * Account details must never be hardcoded in components: set these in the
 * hosting environment (e.g. Vercel project env vars) — see `.env.example`.
 * When nothing is configured the booking UI shows an explicit
 * "payments not configured" state instead of inventing account details.
 */
export interface PaymentMethod {
  id: 'telebirr' | 'cbe'
  label: string
  account: string
  accountName: string
}

function envValue(value: string | undefined): string {
  return (value ?? '').trim()
}

export const paymentMethods: PaymentMethod[] = [
  {
    id: 'telebirr' as const,
    label: 'Telebirr',
    account: envValue(import.meta.env.VITE_PAYMENT_TELEBIRR_ACCOUNT),
    accountName: envValue(import.meta.env.VITE_PAYMENT_TELEBIRR_NAME),
  },
  {
    id: 'cbe' as const,
    label: 'CBE Birr',
    account: envValue(import.meta.env.VITE_PAYMENT_CBE_ACCOUNT),
    accountName: envValue(import.meta.env.VITE_PAYMENT_CBE_NAME),
  },
].filter((method) => method.account.length > 0)

export const paymentsConfigured = paymentMethods.length > 0

/** Prefix used to store the payer's transaction reference on the booking note. */
export const PAYMENT_REFERENCE_PREFIX = 'Payment reference:'

export function paymentReferenceFromNote(note: string): string | null {
  const line = note
    .split('\n')
    .find((entry) => entry.startsWith(PAYMENT_REFERENCE_PREFIX))
  const reference = line?.slice(PAYMENT_REFERENCE_PREFIX.length).trim()
  return reference ? reference : null
}
