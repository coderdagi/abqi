/**
 * Transactional email through the Resend API (https://resend.com/docs).
 * Uses the platform fetch — no extra dependency. The API key comes from
 * RESEND_API_KEY only; when it is missing, sending fails loudly (503 at the
 * route) instead of pretending a code was delivered.
 */
import { config } from './config'

export class EmailNotConfiguredError extends Error {
  constructor() {
    super('Email delivery is not configured (RESEND_API_KEY is not set)')
    this.name = 'EmailNotConfiguredError'
  }
}

export class EmailSendError extends Error {
  constructor(status: number) {
    super(`Resend rejected the email (HTTP ${status})`)
    this.name = 'EmailSendError'
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

async function sendEmail(to: string, subject: string, text: string, html: string) {
  if (!config.resendApiKey) throw new EmailNotConfiguredError()
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: config.emailFrom, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) {
    // Log the status only — never the key, and the response body may echo
    // the recipient address.
    console.error(`[email] Resend send failed with HTTP ${res.status}`)
    throw new EmailSendError(res.status)
  }
}

function codeEmail(name: string, intro: string, code: string) {
  const greeting = name ? `Hello ${name},` : 'Hello,'
  const text = [
    greeting,
    '',
    intro,
    '',
    `Your Abqi code is: ${code}`,
    '',
    'The code expires in 60 minutes. If you did not request it, ignore this email.',
    '',
    'Abqi',
  ].join('\n')
  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    `<p>${escapeHtml(intro)}</p>`,
    `<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${escapeHtml(code)}</p>`,
    '<p>The code expires in 60 minutes. If you did not request it, ignore this email.</p>',
    '<p>Abqi</p>',
  ].join('\n')
  return { text, html }
}

export async function sendVerificationCode(
  to: string,
  name: string,
  code: string,
): Promise<void> {
  const { text, html } = codeEmail(
    name,
    'Use this code to verify your email address and finish creating your Abqi account.',
    code,
  )
  await sendEmail(to, 'Your Abqi verification code', text, html)
}

export async function sendPasswordResetCode(
  to: string,
  name: string,
  code: string,
): Promise<void> {
  const { text, html } = codeEmail(
    name,
    'Use this code to reset your Abqi password.',
    code,
  )
  await sendEmail(to, 'Your Abqi password reset code', text, html)
}
