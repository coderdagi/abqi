import fs from 'node:fs'
import path from 'node:path'
import cors from 'cors'
import express from 'express'
import { requireAuth } from './auth'
import { isOriginAllowed } from './security'
import { config } from './config'
import { initDb } from './db'
import { seedIfEmpty } from './seed'
import { ensureFeatureSamples } from './sample-data'
import adminRoutes from './routes/admin'
import authRoutes from './routes/auth'
import documentsRoutes from './routes/documents'
import liveRoutes from './routes/live'
import meRoutes from './routes/me'
import needsRoutes from './routes/needs'
import notificationsRoutes from './routes/notifications'
import requestsRoutes from './routes/requests'
import resourcesRoutes from './routes/resources'
import teachersRoutes from './routes/teachers'
import threadsRoutes from './routes/threads'
import supportRoutes from './routes/support'
import usersRoutes from './routes/users'
import writesRoutes from './routes/writes'

async function main() {
  // 1. Connect (AletCloud Postgres via DATABASE_URL, else embedded PGlite)
  //    + ensure schema + seed demo data on first run.
  const db = await initDb()
  // Demo seed/sample data must never land in a production-mode database.
  if (!config.isProduction) {
    await seedIfEmpty(db)
    await ensureFeatureSamples(db)
  }

  const app = express()
  app.disable('x-powered-by')
  // Credentialed CORS only for explicitly allowlisted origins
  // (CORS_ORIGINS); arbitrary Origin reflection is removed.
  app.use(
    cors({
      credentials: true,
      origin(origin, callback) {
        callback(null, isOriginAllowed(origin, config.corsOrigins))
      },
    }),
  )
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'SAMEORIGIN')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    next()
  })
  // Document uploads arrive as base64 JSON (15 MB file ≈ 20 MB payload);
  // only that router gets the large body limit.
  app.use('/api/documents', express.json({ limit: '22mb' }))
  app.use(express.json({ limit: '1mb' }))

  // 2. API
  app.get('/api/health', (_req, res) => {
    // Do not disclose the DB engine/topology to unauthenticated callers.
    res.json({ ok: true, time: new Date().toISOString() })
  })
  app.use('/api/auth', authRoutes)
  // Public: health (above), login, and the teacher directory. Everything
  // else is default-deny: requireAuth enforces a session whenever
  // REQUIRE_AUTH is on, which is always the case in production (see
  // config.ts). Bookings, children, payments, users and admin routers sit
  // behind this gate, with stricter role guards inside them.
  app.use('/api/teachers', teachersRoutes)
  app.use('/api', requireAuth)
  app.use('/api/me', meRoutes)
  app.use('/api/documents', documentsRoutes)
  app.use('/api/live', liveRoutes)
  app.use('/api', resourcesRoutes) // /bookings /lessons /payments /children /progress
  app.use('/api/requests', requestsRoutes)
  app.use('/api/needs', needsRoutes)
  app.use('/api/threads', threadsRoutes)
  app.use('/api/support', supportRoutes)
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
    console.log(`[api] Abqi server ready on http://localhost:${config.port}`)
    console.log(`[api] health: http://localhost:${config.port}/api/health`)
  })
}

main().catch((err) => {
  console.error('[api] failed to start:', err)
  process.exit(1)
})
