import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const candidates = [
  process.env.ISCC,
  'C:/Program Files (x86)/Inno Setup 6/ISCC.exe',
  'C:/Program Files/Inno Setup 6/ISCC.exe',
  path.join(process.env.LOCALAPPDATA ?? '', 'Programs/Inno Setup 6/ISCC.exe'),
].filter(Boolean)

const iscc = candidates.find((candidate) => existsSync(candidate))
if (!iscc) {
  console.error('ISCC.exe not found. Install Inno Setup 6 or set the ISCC environment variable.')
  process.exit(1)
}

const result = spawnSync(iscc, ['installer/CoastRush.iss'], { stdio: 'inherit' })
process.exit(result.status ?? 1)