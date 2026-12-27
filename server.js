import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { PhoneLink } from './monitor/phone.js'
import { Library } from './monitor/library.js'

export const PORT = 47831
const publicRoot = fileURLToPath(new URL('./public/', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript;charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.txt': 'text/plain',
}
const local = '127.0.0.1'

function securityHeaders(res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  )
  res.setHeader('Referrer-Policy', 'no-referrer')
}
async function staticFile(req, res, mobile = false) {
  const name = req.url === '/' ? 'index.html' : req.url.slice(1)
  if (
    !/^(vendor\/)?[\w.-]+$/.test(name) ||
    !mime[path.extname(name)] ||
    (mobile && name === 'share.js')
  ) {
    res.writeHead(404)
    res.end()
    return
  }
  let body
  try {
    body = await fs.promises.readFile(path.join(publicRoot, name))
  } catch {
    res.writeHead(404)
    res.end()
    return
  }
  if (mobile && name === 'index.html') {
    body = body.toString('utf8').replace('<html lang="en">', '<html lang="en" data-client="phone">')
  }
  res.setHeader('Content-Type', mime[path.extname(name)])
  res.end(body)
}
export function serve({
  port = PORT,
  root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects'),
  autoClose = false,
  phoneOptions = {},
} = {}) {
  const library = new Library(root),
    version = randomUUID()
  let lastClient = Date.now(),
    timer,
    payload,
    etag
  let snapshot
  const phone = new PhoneLink({
    ...phoneOptions,
    read: () => ({ data: payload ? snapshot : null, etag }),
    keepAlive: () => {
      lastClient = Date.now()
    },
    headers: securityHeaders,
    staticFile,
  })
  function update() {
    phone.expire()
    const revision = library.revision
    try {
      const data = library.scan()
      if (!payload || revision !== library.revision) {
        etag = '"' + version + '-' + library.revision + '"'
        snapshot = data
        payload = JSON.stringify(data)
      }
    } catch {
      payload = null
    }
  }
  const server = http.createServer(async (req, res) => {
    const address = local + ':' + server.address().port
    securityHeaders(res)
    function stop(code) {
      res.writeHead(code)
      res.end()
    }
    if (
      req.headers.host !== address ||
      ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']) ||
      (req.headers.origin && req.headers.origin !== 'http://' + address)
    )
      return stop(403)
    try {
      if (req.url === '/phone') {
        if (req.headers['x-sidecar'] !== 'office') return stop(403)
        res.setHeader('Content-Type', 'application/json')
        if (req.method === 'GET') return res.end(JSON.stringify(phone.status()))
        if (
          req.method !== 'POST' ||
          req.headers.origin !== 'http://' + address ||
          req.headers['content-type'] !== 'application/json'
        )
          return stop(403)
        let text = ''
        for await (const chunk of req) {
          text += chunk
          if (text.length > 512) return stop(413)
        }
        const choice = JSON.parse(text)
        if (choice.action === 'start') {
          try {
            return res.end(JSON.stringify(await phone.start(choice)))
          } catch (error) {
            return stop(error.message === 'address' ? 400 : 409)
          }
        }
        if (choice.action === 'stop') {
          phone.stop()
          return res.end(JSON.stringify(phone.status()))
        }
        return stop(400)
      }
      if (req.url === '/signal' && req.method === 'POST') {
        if (
          req.headers.origin ||
          req.headers['x-sidecar'] !== 'notification' ||
          req.headers['sec-fetch-mode']
        )
          return stop(403)
        let body = ''
        for await (const chunk of req) {
          body += chunk
          if (body.length > 512) return stop(413)
        }
        const { id, kind } = JSON.parse(body)
        if (typeof id === 'string') library.notify(id, kind)
        return stop(204)
      }
      if (req.method !== 'GET') return stop(405)
      if (req.url === '/health') {
        res.end('sidecar-office-v1')
        return
      }
      if (req.url === '/state') {
        if (req.headers['x-sidecar'] !== 'office') return stop(403)
        lastClient = Date.now()
        if (!payload) return stop(503)
        res.setHeader('ETag', etag)
        if (req.headers['if-none-match'] === etag) return stop(304)
        res.setHeader('Content-Type', 'application/json')
        res.end(payload)
        return
      }
      if (req.url === '/' || req.url === '/index.html') lastClient = Date.now()
      await staticFile(req, res)
    } catch (e) {
      stop(e.code === 'ENOENT' ? 404 : 400)
    }
  })
  server.listen(port, local, () => {
    const url = 'http://' + local + ':' + server.address().port
    console.log('Sidecar is listening locally at ' + url)
    update()
    timer = setInterval(() => {
      if (autoClose && !phone.active && Date.now() - lastClient > 5 * 60000) {
        clearInterval(timer)
        server.close()
        return
      }
      update()
    }, 1500)
  })
  server.on('close', () => {
    clearInterval(timer)
    phone.stop()
  })
  return server
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  serve({ autoClose: process.argv.includes('--auto-close') }).on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? 'Port 47831 is already in use.' : e.message)
    process.exitCode = 1
  })
}
