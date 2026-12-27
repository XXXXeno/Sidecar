import { icon } from './icons.js'
import { esc } from './panels.js'
import { qrcode } from './vendor/qrcode.js'

function draw(canvas, url) {
  const code = qrcode(0, 'M')
  code.addData(url)
  code.make()
  const n = code.getModuleCount()
  const unit = 10
  canvas.width = canvas.height = (n + 8) * unit
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = '#151326'
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (code.isDark(i, j)) {
        c.fillRect((j + 4) * unit, (i + 4) * unit, unit, unit)
      }
}
function timeLeft(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000))
  return Math.floor(sec / 60) + 'm ' + String(sec % 60).padStart(2, '0') + 's'
}
export function sharing(opts) {
  const phone = document.getElementById('phone')
  phone.hidden = false
  const modal = document.createElement('dialog')
  modal.id = 'pairing'
  modal.setAttribute('aria-labelledby', 'pairTitle')
  modal.innerHTML =
    '<button type="button" id="pairClose" class="round" aria-label="Close phone sharing">' +
    icon('close') +
    '</button><span class="pairIcon">' +
    icon('phone', 28) +
    '</span><section id="pairBody"></section>'
  document.body.append(modal)
  const $ = (id) => document.getElementById(id)
  let key = '',
    timer,
    request = 0,
    active
  async function api(choice) {
    const r = await fetch('/phone', {
      method: choice ? 'POST' : 'GET',
      headers: { 'X-Sidecar': 'office', ...(choice ? { 'Content-Type': 'application/json' } : {}) },
      body: choice ? JSON.stringify(choice) : undefined,
      signal: AbortSignal.timeout(6000),
    })
    if (!r.ok)
      throw Error(
        r.status === 409
          ? 'Port 47832 is in use or sharing is already open. Reopen this panel.'
          : 'Cannot reach the phone service. Restart Sidecar on this PC.',
      )
    return r.json()
  }
  function state(s) {
    active = s
    const on = s.state !== 'off'
    phone.classList.toggle('sharing', on)
    phone.title = on ? 'Manage phone sharing' : 'Connect phone'
    if (!modal.open) return
    const u = s.state + ':' + (s.qr || s.address || JSON.stringify(s.adapters))
    if (key !== u) {
      key = u
      const body = $('pairBody')
      if (!on) {
        const select = s.adapters
          .map(
            (a) =>
              '<option value="' +
              esc(a.address) +
              '">' +
              esc(a.label) +
              ' · ' +
              esc(a.address) +
              '</option>',
          )
          .join('')
        body.innerHTML =
          '<h2 id="pairTitle">Watch on your phone</h2><p>Connect both devices to the same trusted Wi-Fi. On iPhone, scan the code in Camera and tap the link to open Sidecar.</p>' +
          (select
            ? '<div class="pairOptions"><label for="netChoice">Computer connection</label><select id="netChoice">' +
              select +
              '</select>' +
              '<label><input id="allowNames" type="checkbox" ' +
              (opts.masked ? '' : 'checked') +
              '> Show names and task text</label>' +
              '<label><input id="allowHistory" type="checkbox"> Include other recent sessions</label></div>' +
              '<button class="primary" id="pairStart">Show pairing code ' +
              icon('right', 17) +
              '</button><small>One phone · Read only · Latest session by default</small><small>The feed is encrypted. The local page loads over HTTP, so only use a network you trust.</small>'
            : '<p class="notice">No local IPv4 connection found. Join your home network, then reopen this panel.</p>')
        if (select)
          $('pairStart').onclick = () =>
            refresh({
              action: 'start',
              address: $('netChoice').value,
              names: $('allowNames').checked,
              all: $('allowHistory').checked,
            })
      } else {
        const paired = s.state === 'paired'
        body.innerHTML =
          '<h2 id="pairTitle">' +
          (paired ? 'Phone linked' : 'Scan with your camera') +
          '</h2>' +
          (paired
            ? '<div class="linked">' +
              icon('check', 32) +
              '</div><p>Keep your PC awake and Sidecar running. You can close this panel.</p><p class="scope">' +
              (s.settings.all ? 'Recent sessions' : 'Latest session only') +
              ' · ' +
              (s.settings.names ? 'Names visible' : 'Names hidden') +
              '</p>'
            : '<p>Point your iPhone camera at the code and tap the link. Keep the code private.</p><canvas id="pairCode" aria-label="One-use phone invitation"></canvas>') +
          '<div id="pairTimer"></div><button class="primary" id="pairStop">Stop sharing</button>' +
          (!paired
            ? '<details><summary>Phone won’t connect?</summary><small>Check that your phone is on the same home network. Guest Wi-Fi and Windows Firewall can block this connection. See the iPhone section of the Sidecar guide on GitHub.</small><button id="copyPair">Copy one-use link</button></details>'
            : '<small>Sharing ends after 15 minutes without a phone update, or after 12 hours.</small>')
        if (!paired) {
          draw($('pairCode'), s.qr)
          $('copyPair').onclick = async () => {
            try {
              await navigator.clipboard.writeText(s.qr)
              $('copyPair').textContent = 'Link copied'
            } catch {
              $('copyPair').textContent = 'Use your phone camera instead'
            }
          }
        }
        $('pairStop').onclick = () => refresh({ action: 'stop' })
      }
    }
    if (on && $('pairTimer')) {
      $('pairTimer').textContent =
        s.state === 'waiting'
          ? 'Code expires in ' + timeLeft(s.expires - Date.now())
          : Date.now() - s.last > 13000
            ? 'Waiting for phone to reconnect'
            : 'Receiving activity · ' + s.address
    }
  }
  async function refresh(choice) {
    clearTimeout(timer)
    const version = ++request
    if (choice) modal.querySelectorAll('button.primary').forEach((b) => (b.disabled = true))
    try {
      const s = await api(choice)
      if (version !== request) return
      state(s)
    } catch (e) {
      if (version !== request) return
      key = ''
      if (modal.open)
        $('pairBody').innerHTML =
          '<h2 id="pairTitle">Sharing unavailable</h2><p>' +
          esc(e.message) +
          '</p><button id="pairRetry" class="primary">Try again</button>'
      if ($('pairRetry')) $('pairRetry').onclick = () => refresh()
    } finally {
      if (version === request && (modal.open || active?.state !== 'off'))
        timer = setTimeout(() => refresh(), modal.open ? 1100 : 10000)
    }
  }
  function open() {
    if (modal.open) return
    $('pairBody').innerHTML = '<h2 id="pairTitle">Connecting…</h2>'
    modal.showModal()
    key = ''
    refresh()
  }
  phone.onclick = open
  $('pairClose').onclick = () => modal.close()
  modal.addEventListener('close', () => {
    key = ''
    $('pairBody').replaceChildren()
  })
  window.addEventListener('hashchange', () => {
    if (location.hash === '#phone') {
      history.replaceState(null, '', '/')
      open()
    }
  })
  if (location.hash === '#phone') {
    history.replaceState(null, '', '/')
    open()
  } else refresh()
  return open
}
