/**
 * Mengeksekusi seluruh file SQL di scripts/seed-chunks/*.sql secara berurutan ke Cloudflare D1.
 * Penggunaan:
 *   node scripts/apply-seed-d1.mjs --local
 *   node scripts/apply-seed-d1.mjs --remote
 *   node scripts/apply-seed-d1.mjs --remote --from=5
 */

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CHUNKS_DIR = path.resolve(__dirname, 'seed-chunks')
const DB_NAME = 'simulasi-cat-cpns-db'

const args = process.argv.slice(2)
const isRemote = args.includes('--remote')
const fromArg = args.find((a) => a.startsWith('--from='))
const startFrom = fromArg ? Number(fromArg.split('=')[1]) : 0

const files = fs
  .readdirSync(CHUNKS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()

if (!files.length) {
  console.error('Tidak ada file SQL di scripts/seed-chunks/. Jalankan node scripts/build-seed.mjs terlebih dahulu.')
  process.exit(1)
}

const wranglerCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const targetFlag = isRemote ? '--remote' : '--local'

console.log(`Mulai seed ${files.length} chunk ke D1 (${targetFlag})...`)

for (let i = 0; i < files.length; i++) {
  if (i < startFrom) continue
  const file = files[i]
  const relPath = `scripts/seed-chunks/${file}`
  process.stdout.write(`[${i + 1}/${files.length}] Executing ${file} (${targetFlag})... `)
  try {
    execFileSync(
      wranglerCmd,
      ['wrangler', 'd1', 'execute', DB_NAME, targetFlag, '--yes', `--file=${relPath}`],
      { stdio: 'pipe', shell: process.platform === 'win32' }
    )
    console.log('OK')
  } catch (err) {
    console.log('FAILED')
    console.error(err.stderr?.toString() || err.stdout?.toString() || err.message)
    console.error(`Resume dengan: node scripts/apply-seed-d1.mjs ${targetFlag} --from=${i}`)
    process.exit(1)
  }
}

console.log(`✔ Semua ${files.length} chunk berhasil di-seed ke D1 (${targetFlag})!`)
