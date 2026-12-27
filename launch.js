import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { PORT } from './server.js'
const url = 'http://127.0.0.1:' + PORT
const cwd = fileURLToPath(new URL('.', import.meta.url))
async function running() {
  try {
    return (
      (await (await fetch(url + '/health', { signal: AbortSignal.timeout(2000) })).text()) ===
      'sidecar-office-v1'
    )
  } catch {
    return false
  }
}
function run(exe, args, background = false) {
  const proc = spawn(exe, args, { cwd, detached: true, windowsHide: background, stdio: 'ignore' })
  proc.unref()
}
if (!(await running())) {
  run(process.execPath, ['server.js', '--auto-close'], true)
  for (let n = 0; n < 40 && !(await running()); n++) await wait(250)
}
if (!(await running()))
  throw Error('Cannot open Sidecar. Check local port ' + PORT + ' or run node server.js for diagnostics.')
const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]
  .map((d) => d + '\\Microsoft\\Edge\\Application\\msedge.exe')
  .find((f) => fs.existsSync(f))
const page = process.argv.includes('--phone')
  ? url + '/#phone'
  : process.argv.includes('--demo')
    ? url + '/#demo'
    : url
if (edge && !process.argv.includes('--browser')) run(edge, ['--app=' + page, '--window-size=1180,820'])
else if (process.platform === 'win32') run('rundll32.exe', ['url.dll,FileProtocolHandler', page])
else run(process.platform === 'darwin' ? 'open' : 'xdg-open', [page])
