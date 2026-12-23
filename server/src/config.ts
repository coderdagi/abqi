import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import 'dotenv/config'

const dir = path.dirname(fileURLToPath(import.meta.url))

const nodeEnv = (process.env.NODE_ENV ?? 'development').trim()
const isProduction = nodeEnv === 'production'

const configuredJwtSecret = (process.env.JWT_SECRET ?? '').trim()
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
const jwtSecret =
  configuredJwtSecret || randomBytes(32).toString('hex')

// QUARANTINE (Phase 4): this Express API is not the production backend
// (production is Vercel + Supabase). Refuse to start in production mode
// unless an operator explicitly acknowledges that in the environment.
if (
  isProduction &&
  process.env.EXPRESS_QUARANTINE_ACK !==
    'i-understand-express-is-not-production'
) {
  throw new Error(
    'Refusing to start: server/ is quarantined and is not the production backend. ' +
      'Set EXPRESS_QUARANTINE_ACK=i-understand-express-is-not-production only for a deliberate, reviewed deployment.'
  )
}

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
   * PostgreSQL connection string. Empty = embedded PGlite (zero setup,
   * data persisted under server/data/). Set this to your AletCloud
   * connection string to use the managed database instead, or to the
   * project's Supabase Postgres connection string to read/write the same
   * `teachers` table the frontend reads via Supabase's JS client (see
   * "Teacher directory and Supabase" in server/README.md).
   */
  databaseUrl: (process.env.DATABASE_URL ?? '').trim(),

  /** CA certificate for TLS verification (AletCloud downloads a .pem). */
  sslRootCert: (process.env.PGSSLROOTCERT ?? '').trim(),

  /** 'verify-full' | 'require' | 'disable' */
  sslMode: (process.env.PG_SSL ?? '').trim() || 'verify-full',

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

  /**
   * Credentialed CORS allowlist (comma-separated origins in CORS_ORIGINS).
   * Empty = no cross-origin browser access. Never reflect arbitrary origins.
   */
  corsOrigins: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),

  /** Persisted directory for the embedded database. */
  dataDir: path.resolve(dir, '..', 'data'),

  /** Uploaded files (PDFs, images) — served through /api/documents/:id/file. */
  filesDir: path.resolve(dir, '..', 'uploads'),

  /** Frontend production build served by this server when present. */
  distDir: path.resolve(dir, '..', '..', 'dist'),
}
