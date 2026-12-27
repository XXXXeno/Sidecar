import { icon } from './icons.js'
import { esc, tag } from './panels.js'
import { ago, action } from './model.js'

function face(worker) {
  const alert = worker.mode === 'input' || worker.mode === 'error'
  const rest = ['idle', 'off', 'quiet'].includes(worker.mode)
  const eyes = alert
    ? '<path d="M18 16v6m0 3v.3"/>'
    : rest
      ? '<path d="M11 21h4m6 0h4"/>'
      : '<g class="eyes"><path d="M12 18v3m12-3v3M16 23q2 2 4 0"/></g>'
  return (
    '<svg class="bot" width="36" height="34" viewBox="0 0 36 34" aria-hidden="true">' +
    '<path fill="none" stroke="currentColor" stroke-width="2.5" d="M18 9V5M2 16v6m32-6v6"/><circle fill="currentColor" cx="18" cy="4" r="2.6"/>' +
    '<rect fill="currentColor" x="4" y="8" width="28" height="23" rx="8"/><rect fill="#171729" x="7" y="12" width="22" height="15" rx="5"/>' +
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.2">' +
    eyes +
    '</g></svg>'
  )
}
function miniContent({ data, heading, now, inbox, online, mode, reduced }) {
  const live = online && mode === 'Live'
  const alert = online ? inbox.attention[0] : null
  const hint =
    mode !== 'Live'
      ? mode
      : !online
        ? 'Offline'
        : data.working.length
          ? data.working.length + ' working'
          : data.all.length
            ? 'Office quiet'
            : 'Waiting'
  const people = data.team.slice(0, 3)
  const rows = people
    .map((w) => {
      const event = w.events.at(-1)
      let detail = w.detail || ''
      if (!detail && event && ['quiet', 'idle', 'think'].includes(w.mode)) {
        detail = [action(event, w.agent), event.file].filter(Boolean).join(' · ')
      }
      const label = [w.label, detail === w.label ? '' : detail].filter(Boolean).join(' · ')
      return (
        '<button data-id="' +
        esc(w.id) +
        '" class="person" style="--color:' +
        w.accent +
        '"><span>' +
        face(w) +
        '</span><span class="name"><b>' +
        esc(w.name) +
        '</b><small class="' +
        tag(w.mode) +
        '" title="' +
        esc(label) +
        '">' +
        esc(label) +
        '</small></span><time>' +
        (w.last ? esc(ago(now - w.last)) : '') +
        '</time>' +
        icon('right', 14) +
        '</button>'
      )
    })
    .join('')
  const attention = alert
    ? '<button class="attention" data-go="alerts">' +
      icon('bell', 15) +
      '<span>' +
      esc(alert.label) +
      ' · ' +
      esc(alert.name) +
      '</span>' +
      icon('right', 14) +
      '</button>'
    : ''
  return (
    '<div class="top ' +
    (reduced ? 'still' : '') +
    '"><button data-go="office" title="Open office"><img width="25" src="' +
    new URL('/logo.svg', location.href).href +
    '" alt="">Sidecar</button>' +
    '<span class="state ' +
    (live ? 'on' : '') +
    '">' +
    esc(hint) +
    '</span><button class="more" data-go="alerts" title="View live alerts">' +
    icon('bell', 16) +
    (alert ? '<b>' + inbox.attention.length + '</b>' : '') +
    '</button></div>' +
    '<h1 title="' +
    esc(heading) +
    '">' +
    esc(heading) +
    '</h1>' +
    attention +
    '<div class="people">' +
    (rows || '<p>Start a Claude Code session on your PC to see activity.</p>') +
    (data.team.length > people.length
      ? '<button class="team" data-go="team">View all ' +
        data.team.length +
        ' workers ' +
        icon('right', 13) +
        '</button>'
      : '') +
    '</div>' +
    '<footer><button data-go="board" title="Open the project board">' +
    icon('file', 15) +
    data.stats.files +
    ' edited</button><button data-go="activity" title="Open activity">' +
    icon('terminal', 15) +
    data.stats.calls +
    ' calls</button><button data-go="recap">' +
    icon('recap', 16) +
    ' Recap</button></footer>'
  )
}

export function miniMonitor({ button, select, pulse, notice }) {
  let child,
    host,
    opening = false,
    last = '',
    draw
  button.hidden = false
  function reset() {
    child = null
    host = null
    last = ''
    button.classList.remove('chosen')
    button.setAttribute('aria-pressed', 'false')
    button.title = 'Mini monitor (M)'
  }
  function refresh(ctx) {
    draw = ctx
    if (!host || !child || child.closed) return
    const html = miniContent(ctx)
    if (html === last) return
    const list = host.querySelector('.people')
    const scroll = list?.scrollTop || 0
    const focus = host.ownerDocument.activeElement?.dataset?.id
    host.innerHTML = html
    host.querySelector('.people').scrollTop = scroll
    if (focus) host.querySelector('[data-id="' + CSS.escape(focus) + '"]')?.focus({ preventScroll: true })
    last = html
  }
  function close() {
    if (child && !child.closed) child.close()
    reset()
  }
  async function toggle() {
    if (opening) return
    if (child && !child.closed) {
      close()
      return
    }
    opening = true
    try {
      const floating = typeof window.documentPictureInPicture?.requestWindow === 'function'
      child = floating
        ? await window.documentPictureInPicture.requestWindow({ width: 374, height: 338 })
        : window.open('', '_blank', 'popup,width=374,height=338')
      if (!child) throw Error('No window')
      const win = child
      const doc = win.document
      doc.title = 'Sidecar · Mini monitor'
      const style = doc.createElement('link')
      style.rel = 'stylesheet'
      style.href = new URL('/mini.css', location.href).href
      doc.head.append(style)
      host = doc.createElement('main')
      doc.body.append(host)
      host.addEventListener('click', (e) => {
        const target = e.target.closest('button')
        if (!target) return
        window.focus()
        select(target.dataset)
      })
      // The browser can throttle timers in a covered main window. Keep the
      // visible mini monitor fresh without polling twice when both are visible.
      const timer = win.setInterval(() => {
        if (document.hidden) pulse()
      }, 2300)
      win.addEventListener(
        'pagehide',
        () => {
          win.clearInterval(timer)
          if (child === win) reset()
        },
        { once: true },
      )
      button.classList.add('chosen')
      button.setAttribute('aria-pressed', 'true')
      button.title = 'Close mini monitor (M)'
      if (draw) refresh(draw)
    } catch {
      close()
      notice('Could not open the mini monitor. Try a separate Edge or Chrome tab.')
    } finally {
      opening = false
    }
  }
  button.onclick = toggle
  window.addEventListener('pagehide', close)
  reset()
  return { refresh, toggle }
}
