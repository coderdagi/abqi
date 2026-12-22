import path from 'node:path'
import { fileURLToPath } from 'node:url'
import 'dotenv/config'

const dir = path.dirname(fileURLToPath(import.meta.url))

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

  jwtSecret: process.env.JWT_SECRET ?? 'abqi-dev-secret-change-me',

  /** When true, /api routes require a valid session (admin for /api/admin). */
  requireAuth: process.env.REQUIRE_AUTH === 'true',

  /** Persisted directory for the embedded database. */
  dataDir: path.resolve(dir, '..', 'data'),

  /** Uploaded files (PDFs, images) — served through /api/documents/:id/file. */
  filesDir: path.resolve(dir, '..', 'uploads'),

  /** Frontend production build served by this server when present. */
  distDir: path.resolve(dir, '..', '..', 'dist'),
}
