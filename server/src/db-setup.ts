/**
 * Standalone schema + seed run — useful to prepare a fresh AletCloud
 * database before starting the API:
 *
 *   DATABASE_URL=postgres://... pnpm db:setup
 *
 * Without DATABASE_URL it prepares the embedded PGlite database instead.
 */
import { initDb } from './db'
import { seedIfEmpty } from './seed'

const db = await initDb()
const seeded = await seedIfEmpty(db)
console.log(seeded ? '[setup] database seeded ✅' : '[setup] database already populated ✅')
process.exit(0)
