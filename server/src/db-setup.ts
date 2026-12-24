/**
 * Standalone schema + seed run — prepares the SQLite file database
 * (SQLITE_PATH, default ../abqi-data/abqi.db next to the app root) and
 * seeds demo data when empty. Development helper; production boots apply
 * the schema automatically and never seed.
 */
import { initDb } from './db'
import { seedIfEmpty } from './seed'

const db = await initDb()
const seeded = await seedIfEmpty(db)
console.log(seeded ? '[setup] database seeded ✅' : '[setup] database already populated ✅')
process.exit(0)
