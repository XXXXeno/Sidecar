// Windows owns this process through its private input pipe. There is no
// network endpoint for stopping the desktop or executing commands.
import { once } from 'node:events'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { serve } from '../server.js'

export function desktopHost(input, options = {}) {
  const server = serve({ autoClose: true, ...options })
  const stop = () => {
    server.close()
    server.closeAllConnections()
  }
  input.once('end', stop)
  input.once('error', stop)
  input.resume()
  const dispose = () => {
    input.off('end', stop)
    input.off('error', stop)
    input.destroy()
  }
  server.once('close', dispose)
  server.once('error', dispose)
  return server
}

// Uses a separate random loopback port and a deliberately absent projects
// folder. A package check cannot read a user's sessions or start sharing.
async function check() {
  const root = fileURLToPath(new URL('./host.js/no-projects', import.meta.url))
  const server = serve({ port: 0, root })
  await once(server, 'listening')
  try {
    const url = 'http://127.0.0.1:' + server.address().port
    const get = async (path) => {
      const res = await fetch(url + path, {
        headers: { 'X-Sidecar': 'office' },
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) throw Error('Unavailable resource')
      return res.text()
    }
    const data = JSON.parse(await get('/state'))
    if (!data.ready || data.sessions.length || JSON.parse(await get('/phone')).state !== 'off')
      throw Error('Unexpected state')
    if ((await get('/health')) !== 'sidecar-office-v1') throw Error('Unexpected listener')
    for (const page of [
      '/',
      '/app.js',
      '/demo.js',
      '/office.js',
      '/timing.js',
      '/vendor/three.module.min.js',
      '/mini.css',
      '/share.js',
    ]) {
      if (!(await get(page)).length) throw Error('Empty asset')
    }
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.includes('--self-test')) await check()
  else
    desktopHost(process.stdin).on('error', (error) => {
      process.exitCode = error.code === 'EADDRINUSE' ? 98 : 1
    })
}
