import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import 'dotenv/config'

const dir = path.dirname(fileURLToPath(import.meta.url))

const nodeEnv = (process.env.NODE_ENV ?? 'development').trim()
const isProduction = nodeEnv === 'production'

function env(name: string): string {
  return (process.env[name] ?? '').trim()
}

/* --- MySQL (Plesk / Ethio Telecom) ---------------------------------------
 * Primary database configuration. Values come only from the environment —
 * never hardcode credentials. Production fails closed when any required
 * variable is missing instead of silently falling back to an embedded or
 * demo database. */
const db = {
  host: env('DB_HOST'),
  port: Number(env('DB_PORT') || 3306),
  user: env('DB_USER'),
  password: process.env.DB_PASSWORD ?? '',
  name: env('DB_NAME'),
}
const dbConfigured = Boolean(db.host || db.user || db.name || db.password)
const missingDbVars = (
  [
    ['DB_HOST', db.host],
    ['DB_USER', db.user],
    ['DB_PASSWORD', db.password],
    ['DB_NAME', db.name],
  ] as const
)
  .filter(([, value]) => !value)
  .map(([name]) => name)

if (isProduction && missingDbVars.length > 0) {
  throw new Error(
    `Missing required database environment variable(s): ${missingDbVars.join(', ')}. ` +
      'Refusing to start in production without the MySQL configuration.'
  )
}
if (dbConfigured && missingDbVars.length > 0) {
  throw new Error(
    `Incomplete database configuration: ${missingDbVars.join(', ')} not set. ` +
      'Set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME together.'
  )
}
if (!Number.isInteger(db.port) || db.port < 1 || db.port > 65535) {
  throw new Error('DB_PORT must be a valid TCP port number.')
}

/* --- Email (Resend) -------------------------------------------------------
 * Signup verification and password-reset codes are sent through the Resend
 * API. Production fails closed without a key: an auth system that cannot
 * send codes must not pretend accounts were verified. */
const resendApiKey = env('RESEND_API_KEY')
if (isProduction && !resendApiKey) {
  throw new Error(
    'RESEND_API_KEY is required in production. Refusing to start without email delivery for verification codes.'
  )
}

const configuredJwtSecret = env('JWT_SECRET')
if (
  isProduction &&
  (configuredJwtSecret.length < 32 ||
    /change-?me|dev-secret|placeholder/i.test(configuredJwtSecret))
) {
  throw new Error(
    'JWT_SECRET must be set to a strong random value (at least 32 characters) in production. Refusing to start with a missing or known-default secret.'
  )
}
// Outside production, fall back to an ephemeral per-boot secret so local
// sessions work without a forgeable known value; restarting the server
// invalidates existing sessions. Set JWT_SECRET to keep sessions stable.
const jwtSecret = configuredJwtSecret || randomBytes(32).toString('hex')

if (isProduction && process.env.REQUIRE_AUTH === 'false') {
  throw new Error(
    'REQUIRE_AUTH=false is not allowed in production. Refusing to start with authentication disabled.'
  )
}
const requireAuth =
  process.env.REQUIRE_AUTH === 'true' ||
  (isProduction && process.env.REQUIRE_AUTH !== 'false')

export const config = {
  /** API port — the Vite dev proxy targets this. */
  port: Number(process.env.PORT ?? 4000),

  /**
   * MySQL connection settings from DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/
   * DB_NAME, or null when unset (local development only — production
   * refuses to start without them, see above).
   */
  db: dbConfigured ? db : null,

  /**
   * Legacy alternative to the DB_* variables: a mysql:// or postgres://
   * connection string. Empty (and no DB_* set) = embedded PGlite for
   * zero-setup local development. DB_* takes precedence when both are set.
   */
  databaseUrl: env('DATABASE_URL'),

  /** CA certificate for TLS verification (AletCloud downloads a .pem). */
  sslRootCert: env('PGSSLROOTCERT'),

  /** 'verify-full' | 'require' | 'disable' */
  sslMode: env('PG_SSL') || 'verify-full',

  /** Resend API key for verification / password-reset email. */
  resendApiKey,

  /** Sender for auth email; the domain must be verified in Resend. */
  emailFrom: env('EMAIL_FROM') || 'Abqi <admin@send.abqi.org.et>',

  /**
   * Allowed cross-origin browser origins (comma-separated). Empty means:
   * reflect any origin in development (Vite proxy usually makes this moot),
   * and no cross-origin access in production (serve the SPA same-origin or
   * list its origin here).
   */
  corsOrigins: env('CORS_ORIGIN')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),

  /** Set TRUST_PROXY=true only behind a trusted reverse proxy (Plesk). */
  trustProxy: process.env.TRUST_PROXY === 'true',

  jwtSecret,

  nodeEnv,

  isProduction,

  /**
   * When true, /api routes require a valid session (admin for /api/admin).
   * Defaults on in production and cannot be disabled there; local preview
   * mode (REQUIRE_AUTH unset/false outside production) keeps the demo UI
   * usable without signing in. Never expose preview mode publicly.
   */
  requireAuth,

  /** Persisted directory for the embedded database. */
  dataDir: path.resolve(dir, '..', 'data'),

  /** Uploaded files (PDFs, images) — served through /api/documents/:id/file. */
  filesDir: path.resolve(dir, '..', 'uploads'),

  /** Frontend production build served by this server when present. */
  distDir: path.resolve(dir, '..', '..', 'dist'),
}
