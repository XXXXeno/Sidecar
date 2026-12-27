export const remote = document.documentElement.dataset.client === 'phone'
const storedKey = 'sidecar-tab'
let credentials,
  library,
  closed = false
const token = /^[a-zA-Z0-9_-]{43}$/
const valid = (c) => c && token.test(c.device) && token.test(c.key)
const decode = (s) =>
  Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/') + '='), (c) => c.charCodeAt(0))
const buttons = () => document.getElementById('linkGate')
if (remote)
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#p=')) location.reload()
  })
function clearCredentials() {
  credentials = null
  try {
    sessionStorage.removeItem(storedKey)
    sessionStorage.removeItem('sidecar-reviews')
  } catch {}
}
function gate(title, text, retry = false) {
  const screen = buttons()
  screen.hidden = false
  screen.querySelector('h2').textContent = title
  screen.querySelector('p').textContent = text
  screen.querySelector('button').hidden = !retry
  screen.querySelector('button').onclick = () => {
    if (closed) return
    gate('Reconnecting', 'Checking the link to your computer…')
    window.dispatchEvent(new Event('sidecar-retry'))
  }
  document.title = title + ' · Sidecar'
}
function disconnect(title = 'Phone disconnected') {
  closed = true
  clearCredentials()
  gate(title, 'Open Phone on your computer and scan a new Sidecar code with your camera.')
}
export async function connect() {
  if (!remote) return true
  const fragment = new URLSearchParams(location.hash.slice(1)).get('p')
  if (location.hash) history.replaceState(null, '', location.pathname)
  if (fragment) {
    clearCredentials()
    const [invite, key] = fragment.split('.')
    if (!token.test(invite) || !token.test(key)) {
      disconnect('Invalid code')
      return false
    }
    try {
      const r = await fetch('/claim', {
        method: 'POST',
        headers: { 'X-Sidecar': 'phone', 'X-Sidecar-Invite': invite },
        signal: AbortSignal.timeout(8000),
      })
      if (!r.ok) {
        disconnect('Code expired or already used')
        return false
      }
      credentials = { device: (await r.json()).device, key }
      try {
        sessionStorage.setItem(storedKey, JSON.stringify(credentials))
      } catch {}
    } catch {
      disconnect('Could not reach your PC')
      return false
    }
  } else {
    try {
      credentials = JSON.parse(sessionStorage.getItem(storedKey))
    } catch {}
  }
  if (!valid(credentials)) {
    disconnect('Pair this phone')
    return false
  }
  library = (await import('./vendor/tweetnacl.js')).default
  // A suspended tab should not present a stale desk as live when it wakes.
  function cover() {
    document.getElementById('copySheet')?.close()
    if (!closed) gate('Reconnecting', 'Checking the link to your computer…')
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cover()
  })
  window.addEventListener('pagehide', cover)
  return true
}
export async function leave() {
  if (!credentials) return
  const device = credentials.device
  disconnect()
  try {
    await fetch('/leave', {
      method: 'POST',
      headers: { 'X-Sidecar': 'phone', 'X-Sidecar-Device': device },
      signal: AbortSignal.timeout(3000),
    })
  } catch {}
}
export function isClosed() {
  return closed
}
export function lost() {
  if (!closed)
    gate(
      'Connection interrupted',
      'Stay on the same Wi-Fi and keep Sidecar open on your PC. Retrying automatically. If sharing stopped, scan a new code.',
      true,
    )
}
export async function readState(etag) {
  const headers = { 'X-Sidecar': remote ? 'phone' : 'office' }
  if (etag) headers['If-None-Match'] = etag
  if (remote) {
    headers['X-Sidecar-Device'] = credentials.device
    if (typeof DecompressionStream === 'function') headers['X-Sidecar-Zip'] = 'gzip'
  }
  const r = await fetch('/state', { headers, signal: AbortSignal.timeout(7000) })
  if (!remote) return r
  if (closed) throw Error('Disconnected')
  if ([401, 403, 404].includes(r.status)) {
    disconnect('Link ended')
    throw Error('Link ended')
  }
  if (r.status === 304) {
    if (!closed && !document.hidden) buttons().hidden = true
    return r
  }
  if (!r.ok) return r
  const data = new Uint8Array(await r.arrayBuffer())
  const n = library.secretbox.nonceLength
  if (closed) throw Error('Disconnected')
  const plain = library.secretbox.open(data.subarray(n), data.subarray(0, n), decode(credentials.key))
  if (!plain) {
    disconnect('Could not verify the feed')
    throw Error('Invalid message')
  }
  const stream = new Response(plain)
  const result =
    r.headers.get('X-Sidecar-Zip') === 'gzip'
      ? await new Response(stream.body.pipeThrough(new DecompressionStream('gzip'))).json()
      : await stream.json()
  if (closed) throw Error('Disconnected')
  if (!document.hidden) buttons().hidden = true
  return { status: 200, headers: r.headers, ok: true, json: async () => result }
}
