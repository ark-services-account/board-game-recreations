import { existsSync } from 'node:fs'
import { openBank, readSeed } from './store.mjs'

const [path, flag, extra] = process.argv.slice(2)
if (!path || !existsSync(path) || (flag && flag !== '--apply') || extra) {
  console.error('Usage: node site/categories/update.mjs /path/to/categories.sqlite [--apply]')
  process.exitCode = 1
} else {
  const bank = openBank(path)
  try { console.log(JSON.stringify(bank.updateSeed(readSeed(),flag === '--apply'),null,2)) }
  finally { bank.db.close() }
}
