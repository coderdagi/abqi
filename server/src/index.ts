import fs from 'node:fs'
import path from 'node:path'
import cors from 'cors'
import express from 'express'
import { config } from './config'
import { initDb } from './db'
import { seedIfEmpty } from './seed'
import adminRoutes from './routes/admin'
import authRoutes from './routes/auth'
import notificationsRoutes from './routes/notifications'
import requestsRoutes from './routes/requests'
import resourcesRoutes from './routes/resources'
import teachersRoutes from './routes/teachers'
import usersRoutes from './routes/users'
import writesRoutes from './routes/writes'

async function main() {
  // 1. Connect (AletCloud Postgres via DATABASE_URL, else embedded PGlite)
  //    + ensure schema + seed demo data on first run.
  const db = await initDb()
  await seedIfEmpty(db)

  const app = express()
  app.use(cors({ origin: true, credentials: true }))
  app.use(express.json())

  // 2. API
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: db.engine, time: new Date().toISOString() })
  })
  app.use('/api/auth', authRoutes)
  app.use('/api/teachers', teachersRoutes)
  app.use('/api', resourcesRoutes) // /bookings /lessons /payments /children /progress
  app.use('/api/requests', requestsRoutes)
  app.use('/api/notifications', notificationsRoutes)
  app.use('/api/users', usersRoutes)
  app.use('/api/admin', adminRoutes)
  // Mutations: bookings, lessons, payments, children, progress, rides, payouts.
  app.use('/api', writesRoutes)

  // Unknown API route → JSON 404 (never the SPA).
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  // 3. Serve the built frontend when dist/ exists (production).
  const indexHtml = path.join(config.distDir, 'index.html')
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(config.distDir))
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        return res.sendFile(indexHtml)
      }
      next()
    })
  }

  // 4. Errors → JSON.
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      console.error('[api] error:', err)
      res.status(500).json({ error: 'Internal server error' })
    },
  )

  app.listen(config.port, () => {
    console.log(`[api] Abki server ready on http://localhost:${config.port}`)
    console.log(`[api] health: http://localhost:${config.port}/api/health`)
  })
}

main().catch((err) => {
  console.error('[api] failed to start:', err)
  process.exit(1)
})
