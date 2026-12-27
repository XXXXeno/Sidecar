import http from 'node:http'
import os from 'node:os'
import { isIPv4 } from 'node:net'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import nacl from '../public/vendor/tweetnacl.js'

const MINUTE = 60_000
export const MOBILE_PORT = 47832
function privateAddress(ip) {
  if (!isIPv4(ip)) return false
  const [a, b] = ip.split('.').map(Number)
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}
export function adapters(interfaces = os.networkInterfaces()) {
  return Object.entries(interfaces)
    .flatMap(([label, addresses]) =>
      (addresses || [])
        .filter(
          (a) => !a.internal && a.family === 'IPv4' && privateAddress(a.address) && isIPv4(a.netmask),
        )
        .map(({ address, netmask }) => ({ label, address, netmask })),
    )
    .sort(
      (a, b) =>
        Number(/virtual|vpn|wsl|hyper-v|vethernet/i.test(a.label)) -
        Number(/virtual|vpn|wsl|hyper-v|vethernet/i.test(b.label)),
    )
}
export function localPeer(ip, adapter) {
  if (!isIPv4(ip)) return false
  const octets = ip.split('.'),
    server = adapter.address.split('.')
  return adapter.netmask
    .split('.')
    .every((mask, n) => (Number(octets[n]) & mask) === (Number(server[n]) & mask))
}
function matches(input, actual) {
  if (!actual || typeof input !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input)) return false
  return timingSafeEqual(Buffer.from(input), Buffer.from(actual))
}
function token() {
  return randomBytes(32).toString('base64url')
}

// Preserve same-file and same-task counts without passing path-derived IDs
// or user-chosen task IDs through a restricted feed.
function anonymousIds(prefix) {
  const ids = new Map()
  return (key) => {
    if (key == null) return undefined
    if (!ids.has(key)) ids.set(key, prefix + (ids.size + 1))
    return ids.get(key)
  }
}
// Restrict the data on the PC before serializing it for another device.
export function mobileView(data, { names, all }) {
  let sessions = all ? data.sessions : data.sessions.slice(0, 1)
  if (!names) {
    const file = anonymousIds('file-')
    const task = anonymousIds('item-')
    sessions = sessions.map((s) => ({
      id: s.id,
      last: s.last,
      title: '',
      project: 'Local session',
      workers: s.workers.map((w) => ({
        id: w.id,
        agent: w.agent,
        partial: w.partial,
        role: w.agent ? 'Subagent' : 'Claude',
        model: '',
        title: '',
        project: 'Local project',
        events: w.events.map(({ t, kind, tool, duration, plus, minus, fileId, reset, tasks }) => ({
          t,
          kind,
          tool,
          duration,
          plus,
          minus,
          fileId: file(fileId),
          reset,
          tasks: tasks?.map(({ id, status }) => ({ id: task(id), status, subject: 'Task' })),
        })),
      })),
    }))
  }
  return { ready: true, issue: data.issue, sessions, restricted: !names, single: !all }
}

export class PhoneLink {
  constructor({
    read,
    keepAlive,
    staticFile,
    headers,
    port = MOBILE_PORT,
    interfaces = adapters,
    clock = Date.now,
  }) {
    Object.assign(this, { read, keepAlive, staticFile, headers, port, interfaces, clock })
    this.active = null
  }
  status() {
    this.expire()
    const link = this.active
    if (!link)
      return {
        state: 'off',
        adapters: this.interfaces().map(({ label, address }) => ({ label, address })),
      }
    const { adapter, expires, invite, client, settings, last, server } = link
    const url = 'http://' + adapter.address + ':' + server.address().port + '/'
    return {
      state: client ? 'paired' : 'waiting',
      address: adapter.address,
      url,
      expires,
      last,
      settings,
      // This endpoint is only reachable on loopback. The fragment is removed on the phone.
      qr: invite ? url + '#p=' + invite + '.' + link.key.toString('base64url') : undefined,
    }
  }
  expire() {
    const link = this.active
    if (!link) return
    if (
      this.clock() >= link.expires ||
      (link.client && this.clock() - link.last >= 15 * MINUTE) ||
      !this.interfaces().some(
        (a) => a.address === link.adapter.address && a.netmask === link.adapter.netmask,
      )
    ) {
      this.stop()
    }
  }
  stop() {
    const link = this.active
    if (!link) return
    this.active = null
    link.invite = link.client = null
    link.key.fill(0)
    link.cache.clear()
    link.server.close()
    link.server.closeAllConnections()
  }
  async start({ address, names = false, all = false }) {
    if (this.starting || this.active) throw Error('busy')
    const adapter = this.interfaces().find((a) => a.address === address)
    if (!adapter) throw Error('address')
    this.starting = true
    const link = {
      adapter,
      settings: { names: names === true, all: all === true },
      invite: token(),
      key: randomBytes(nacl.secretbox.keyLength),
      client: null,
      expires: this.clock() + 5 * MINUTE,
      last: 0,
      cache: new Map(),
    }
    const srv = http.createServer(
      { headersTimeout: 6000, requestTimeout: 8000, maxHeaderSize: 8192 },
      (req, res) => this.handle(link, req, res),
    )
    link.server = srv
    srv.keepAliveTimeout = 4000
    srv.maxConnections = 32
    try {
      await new Promise((resolve, reject) => {
        srv.once('error', reject)
        srv.listen(this.port, address, () => {
          srv.removeListener('error', reject)
          resolve()
        })
      })
      this.active = link
      srv.on('error', () => {
        if (this.active === link) this.stop()
      })
      return this.status()
    } finally {
      this.starting = false
    }
  }
  async handle(link, req, res) {
    this.headers(res)
    const end = (code) => {
      res.writeHead(code)
      res.end()
    }
    try {
      if (
        link !== this.active ||
        this.clock() >= link.expires ||
        !localPeer(req.socket.remoteAddress, link.adapter)
      )
        return end(403)
      const host = link.adapter.address + ':' + link.server.address().port
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
        return end(403)
      if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) return end(400)
      const browser = req.headers['sec-fetch-site']
      if (req.method === 'GET' && req.url !== '/state') {
        return await this.staticFile(req, res, true)
      }
      if ((browser && browser !== 'same-origin') || req.headers['x-sidecar'] !== 'phone') return end(403)
      if (req.method === 'POST' && req.url === '/claim') {
        if (!matches(req.headers['x-sidecar-invite'], link.invite)) return end(403)
        link.invite = null
        link.client = token()
        link.last = this.clock()
        link.expires = link.last + 12 * 60 * MINUTE
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ device: link.client }))
        return
      }
      if (!matches(req.headers['x-sidecar-device'], link.client)) return end(403)
      if (req.method === 'POST' && req.url === '/leave') {
        end(204)
        if (this.active === link)
          setImmediate(() => {
            if (this.active === link) this.stop()
          })
        return
      }
      if (req.method !== 'GET' || req.url !== '/state') return end(404)
      link.last = this.clock()
      this.keepAlive()
      const { data, etag } = this.read()
      if (!data) return end(503)
      res.setHeader('ETag', etag)
      if (req.headers['if-none-match'] === etag) return end(304)
      const compress = req.headers['x-sidecar-zip'] === 'gzip'
      if (link.version !== etag) {
        link.cache.clear()
        link.version = etag
      }
      if (!link.cache.has(compress)) {
        const text = Buffer.from(JSON.stringify(mobileView(data, link.settings)))
        const message = compress ? gzipSync(text, { level: 3 }) : text
        // A fresh random nonce for every encrypted message. The feed key never
        // appears in request headers, paths, or the response to /claim.
        const nonce = randomBytes(nacl.secretbox.nonceLength)
        link.cache.set(compress, Buffer.concat([nonce, nacl.secretbox(message, nonce, link.key)]))
      }
      res.setHeader('Content-Type', 'application/octet-stream')
      if (compress) res.setHeader('X-Sidecar-Zip', 'gzip')
      res.end(link.cache.get(compress))
    } catch {
      if (!res.headersSent) end(400)
      else res.destroy()
    }
  }
}
