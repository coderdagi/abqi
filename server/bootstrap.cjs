/**
 * Plesk / plain-Node launcher (startup file: server/bootstrap.cjs).
 *
 * Plesk runs `node <startup file>` — it cannot execute TypeScript directly.
 * This bootstrap starts the real server (src/index.ts) through tsx, which is
 * a runtime dependency, so a production `npm install --omit=dev` still works.
 *
 * Plain Node >= 22.6 also works: Plesk just points at this file either way.
 */
const path = require('node:path')
const fs = require('node:fs')
const { spawn } = require('node:child_process')

const root = __dirname
const tsx = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs')
const entry = path.join(root, 'src', 'index.ts')

if (!fs.existsSync(tsx)) {
  console.error('[abki] tsx not found — run: cd server && pnpm install (or npm install)')
  process.exit(1)
}
if (!fs.existsSync(entry)) {
  console.error('[abki] entry not found:', entry)
  process.exit(1)
}

const child = spawn(process.execPath, [tsx, entry], {
  stdio: 'inherit',
  cwd: root,
  env: process.env,
})
child.on('exit', (code) => process.exit(code ?? 0))
