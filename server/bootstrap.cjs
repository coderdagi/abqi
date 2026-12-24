/**
 * Plesk / plain-Node launcher (startup file: server/bootstrap.cjs, or an
 * app.js shim that requires this file).
 *
 * Plesk runs `node <startup file>` — it cannot execute TypeScript directly.
 * This bootstrap starts the real server (src/index.ts) through tsx, which is
 * a runtime dependency, so a production `npm install --omit=dev` still works.
 *
 * It also forwards stop signals to the child so Plesk's Stop/Restart always
 * frees the port (an orphaned child would make the next start fail with
 * EADDRINUSE and Plesk would report "state could not be determined").
 */
const path = require('node:path')
const fs = require('node:fs')
const { spawn } = require('node:child_process')

const root = __dirname
const tsx = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs')
const entry = path.join(root, 'src', 'index.ts')
const distIndex = path.join(root, '..', 'dist', 'index.html')

function die(msg) {
  console.error(`[abqi] ${msg}`)
  process.exit(1)
}

if (!fs.existsSync(tsx)) {
  die(`tsx not found at server/node_modules/tsx — run: cd server && pnpm install (or npm install)`)
}
if (!fs.existsSync(entry)) {
  die(`entry not found: ${entry}`)
}
if (!fs.existsSync(distIndex)) {
  console.warn(
    '[abqi] WARNING: dist/index.html is missing — the API will run but the frontend will NOT be served. Run: pnpm build',
  )
}

// node:sqlite needs --experimental-sqlite on Node 22 (unflagged from 23.4;
// the flag is still accepted there). Without it the server cannot open
// its SQLite database file.
const child = spawn(process.execPath, ['--experimental-sqlite', tsx, entry], {
  stdio: 'inherit',
  cwd: root,
  env: process.env,
})

function forward(signal) {
  try {
    child.kill(signal)
  } catch {
    /* child already gone */
  }
}

// Plesk (and systemd/forever) stop the app with SIGTERM — pass it down.
process.on('SIGTERM', () => {
  forward('SIGTERM')
  setTimeout(() => process.exit(0), 2000).unref()
})
process.on('SIGINT', () => {
  forward('SIGINT')
  setTimeout(() => process.exit(0), 2000).unref()
})
process.on('SIGHUP', () => forward('SIGHUP'))
process.on('exit', () => forward('SIGTERM'))

child.on('error', (err) => {
  console.error('[abqi] failed to start the server process:', err.message)
  process.exit(1)
})
child.on('exit', (code, signal) => {
  if (signal) console.error(`[abqi] server killed by ${signal}`)
  else if (code) console.error(`[abqi] server exited with code ${code}`)
  process.exit(code ?? (signal ? 1 : 0))
})
