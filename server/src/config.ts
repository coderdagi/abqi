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

/* --- Database: SQLite file ------------------------------------------------
 * No database server, host, user or password: the database is one file,
 * opened with Node's built-in node:sqlite. SQLITE_PATH overrides the
 * location; the default is ../abqi-data/abqi.db relative to the app root
 * (server/..), i.e. NEXT TO the git deploy directory — on Plesk that is
 * <domain>/abqi-data/abqi.db while the app deploys into <domain>/api-abqi,
 * so redeploys can never overwrite the data. The directory is created on
 * boot (see db.ts). Legacy DB_*/DATABASE_URL variables are ignored. */
const sqlitePath = env('SQLITE_PATH')
  ? path.resolve(env('SQLITE_PATH'))
  : path.resolve(dir, '..', '..', '..', 'abqi-data', 'abqi.db')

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
   * SQLite database file (env SQLITE_PATH). Default: ../abqi-data/abqi.db
   * next to the app root, outside the git deploy directory.
   */
  sqlitePath,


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

  /** Uploaded files (PDFs, images) — served through /api/documents/:id/file. */
  filesDir: path.resolve(dir, '..', 'uploads'),

  /** Frontend production build served by this server when present. */
  distDir: path.resolve(dir, '..', '..', 'dist'),
}
