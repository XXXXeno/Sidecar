import { remote, readState, leave, lost, isClosed } from './sync.js'
import { installIcons, icon } from './icons.js'
import { Roster, action, role, dateTime, stamp, ago, colors, replayOf, frameAt } from './model.js'
import { panel, esc, tag } from './panels.js'
import {
  afterCheckpoint,
  checkpoint,
  overview,
  readMarks,
  recap,
  recapText,
  saveMark,
} from './insights.js'
import { recapPanel, inboxPanel, sessionRows } from './review.js'
import { askAlerts, desktopAlerts, permission } from './alerts.js'
import { demoSession } from './demo.js'
import { miniMonitor } from './mini.js'
import { screenTimer } from './display.js'

const $ = (id) => document.getElementById(id)
const controls = [
  ['office', 'Office', 'home'],
  ['walk', 'Walk', 'walk'],
  ['director', 'Director', 'film'],
  ['lounge', 'Lounge', 'coffee'],
  ['team', 'Team', 'team'],
  ['board', 'Board', 'board'],
  ['activity', 'Activity', 'activity'],
  ['recap', 'Recap', 'recap'],
]
installIcons()
$('dock').innerHTML = controls
  .map(
    ([id, label, ico], i) =>
      (i === 4 ? '<span class="rule"></span>' : '') +
      '<button id="nav-' +
      id +
      '" data-nav="' +
      id +
      '" aria-label="' +
      label +
      '" title="' +
      label +
      '">' +
      icon(ico, 21) +
      '<span>' +
      label +
      '</span></button>',
  )
  .join('')
const touch = matchMedia('(pointer: coarse)').matches || remote
const compact = matchMedia('(max-width:680px), (pointer: coarse) and (max-height:560px)')
const camerasButton = document.createElement('button')
camerasButton.id = 'nav-cameras'
camerasButton.dataset.nav = 'cameras'
camerasButton.innerHTML = icon('camera', 21) + '<span>Views</span>'
$('nav-office').after(camerasButton)
const counter = document.createElement('b')
counter.hidden = true
$('nav-recap').append(counter)
const quick = document.createElement('div')
quick.id = 'mobileSummary'
$('trail').prepend(quick)
const opts = {
  angle: 'front',
  large: false,
  quality: touch ? 'eco' : 'balanced',
  labels: true,
  masked: false,
  time: 'auto',
  notifications: 'off',
  conserve: true,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
}
try {
  Object.assign(opts, JSON.parse(localStorage.getItem('sidecar-preferences') || '{}'))
} catch {}
let storage
try {
  storage = remote ? sessionStorage : localStorage
} catch {}
let marks = readMarks(storage)
let inbox = overview([], Date.now()),
  reviewScope = '',
  undoReview,
  permissionError = false
const popups = remote ? null : desktopAlerts(jumpTo)
const display = remote
  ? null
  : screenTimer(navigator.wakeLock, document, (current) => {
      $('settings').classList.toggle('awake', current.active)
      $('settings').title = current.active ? 'Settings · ' + current.message : 'Settings'
      if ($('screenTime')) {
        $('screenTime').value = String(current.minutes)
        $('screenState').textContent = current.message
      }
    })
if (display) window.addEventListener('pagehide', () => display.set(0))
const mini = remote
  ? null
  : miniMonitor({
      button: $('mini'),
      notice: notify,
      pulse() {
        if (!pending) {
          clearTimeout(nextPoll)
          poll()
        }
      },
      select({ go, id }) {
        if (document.querySelector('dialog[open]')) return
        setQuiet(false)
        if (id) showWorker(id)
        else if (go === 'office') navigate('office')
        else openDrawer(go)
      },
    })
const blank = () => ({
  team: [],
  all: [],
  working: [],
  alerts: [],
  tasks: [],
  stats: { files: 0, calls: 0, errors: 0, tests: 0 },
})
let app,
  roster = new Roster(),
  source = { sessions: [] },
  session = null,
  pinned = '',
  replay = null,
  etag = '',
  seen = 0
let view = 'office',
  drawer = '',
  who = '',
  back = '',
  filter = 'All',
  eventLimit = 100,
  seats = [],
  data = blank(),
  online = false,
  now = Date.now()
let apiReady = false,
  sceneReady = false,
  notice = '',
  noticeTimer,
  quietTimer,
  lastRender = 0,
  lastContext = '',
  panelKey = '',
  lastSession = '',
  alerted = '',
  fallback = false,
  quiet = false
const labels = [0, 1, 2, 3, 4].map((i) => {
  const b = document.createElement('button')
  b.className = 'name'
  b.hidden = true
  b.style.setProperty('--color', colors[i])
  b.onclick = () => (i > 2 ? showWorker(b.dataset.who) : inspect(i))
  b.onpointerenter = () => app?.highlight(i > 2 ? i + 1 : i)
  b.onpointerleave = () => app?.highlight(-1)
  $('labels').append(b)
  return b
})
const hidden = () => opts.masked || source.restricted
const currentMark = () => (!replay && session ? marks.get(session.id) : null)
const sessionName = () =>
  hidden() ? 'Local session' : session?.title || session?.project || 'Claude Code'
const report = () => recap(data, reviewScope || (currentMark() ? 'since' : 'request'), currentMark(), now)
function updateSignals() {
  const count = online ? inbox.attention.length : 0
  const bell = $('alerts')
  const badge = bell.querySelector('b')
  badge.hidden = !count
  badge.textContent = count > 99 ? '99+' : String(count)
  bell.title = count ? count + ' waiting · View alerts' : 'Alerts across sessions (N)'
  bell.classList.toggle('waiting', !!count)
  bell.classList.toggle('chosen', drawer === 'alerts')
  bell.setAttribute('aria-expanded', String(drawer === 'alerts'))
  const attention = $('attention')
  attention.hidden = !quiet || !count
  if (!attention.hidden)
    updateHTML(
      attention,
      icon('bell', 17) + count + (count === 1 ? ' live alert' : ' live alerts') + icon('right', 16),
    )
  const newCount = afterCheckpoint(data.all, currentMark()).length
  counter.hidden = !newCount
  counter.textContent = newCount > 99 ? '99+' : String(newCount)
  $('nav-recap').title = newCount ? newCount + ' new events since review' : 'Recap (R)'
  $('tryDemo').hidden = !!session || !apiReady || !!drawer || remote || view !== 'office'
}
if (!remote)
  window.addEventListener('storage', (e) => {
    if (e.key === 'sidecar-reviews') {
      marks = readMarks(storage)
      undoReview = null
      reviewScope = ''
      updateSignals()
      if (drawer === 'recap') updatePanel(true)
    }
    if (e.key === 'sidecar-preferences') {
      try {
        const next = JSON.parse(e.newValue || '{}')
        if (['off', 'prompts', 'issues', 'all'].includes(next.notifications)) {
          opts.notifications = next.notifications
          if (opts.notifications === 'off') popups.close()
          if (drawer === 'alerts') updatePanel(true)
        }
      } catch {}
    }
  })
function updateSessionRows() {
  const el = $('sessionRows')
  if (el && !$('sessions').hidden)
    updateHTML(el, sessionRows(inbox, pinned, $('findSession')?.value || ''))
}
function jumpTo(item) {
  if (!item || !source.sessions.some((s) => s.id === item.sessionId)) return
  replay = null
  pinned = item.sessionId
  closeDrawer(false)
  closeSessions()
  view = 'office'
  setQuiet(false)
  app?.mode(view)
  render(true)
  if (data.team.some((w) => w.id === item.workerId)) showWorker(item.workerId)
}
function startDemo() {
  if (remote) return
  closeSessions()
  closeDrawer(false)
  view = 'office'
  app?.mode(view)
  replay = replayOf(demoSession())
  replay.position = replay.frames.find((f) => f.at >= replay.frames[0].at + 65000).clock
  playControls()
  render(true)
}
function seekTo(t) {
  if (!session || !Number.isFinite(t)) return
  const target = replay || replayOf(session)
  const frame = target.frames.find((f) => f.at === t)
  if (!frame) return
  replay = target
  replay.position = frame.clock
  replay.playing = false
  closeDrawer(false)
  view = 'office'
  app?.mode(view)
  playControls()
  render(true)
}
async function copyRecap() {
  const text = recapText(report(), sessionName(), hidden())
  try {
    await navigator.clipboard.writeText(text)
    notify('Recap copied', 2400)
  } catch {
    if (remote && (isClosed() || !online)) return
    const el = $('copySheet')
    el.querySelector('textarea').value = text
    el.showModal()
    el.querySelector('textarea').select()
  }
}
$('copySheet').querySelector('button').onclick = () => $('copySheet').close()
$('copySheet').addEventListener('close', () => {
  $('copySheet').querySelector('textarea').value = ''
})
function review(undo = false) {
  if (replay || !session || !online) return
  const prev = currentMark()
  const next = undo ? undoReview?.prior : checkpoint(data.all)
  undoReview = undo ? null : { id: session.id, prior: prev }
  const persisted = saveMark(storage, marks, session.id, next)
  reviewScope = next ? 'since' : ''
  updateSignals()
  updatePanel(true)
  if (!persisted) notify('Review point lasts until you reload this page')
}
let sharePhone
if (!remote) {
  import('./share.js').then(({ sharing }) => {
    sharePhone = sharing(opts)
  })
}
if (touch) {
  document.body.classList.add('touch')
  $('walkHelp').textContent = 'Move with the joystick · Drag to look'
}
window.addEventListener('pointerdown', wake)

function appReady() {
  if (sceneReady && apiReady && !$('loading').hidden) {
    $('loading').style.opacity = '0'
    setTimeout(() => ($('loading').hidden = true), 410)
  }
}
function notify(message, ms = 4500) {
  clearTimeout(noticeTimer)
  notice = message
  banner()
  noticeTimer = setTimeout(() => {
    notice = ''
    banner()
  }, ms)
}
function banner() {
  const e = $('banner')
  let message = notice
  if (replay?.session.demo) message = 'Demo · Sample activity'
  else if (!online && !replay) message = 'Disconnected · Reopen Start Sidecar.cmd to reconnect'
  else if (source.issue)
    message =
      source.issue === 'missing'
        ? 'No Claude Code logs yet · Start a local session to connect'
        : 'Cannot read the Claude Code projects folder'
  else if (!session && apiReady) message = 'Ready for your first Claude Code session'
  else if (fallback && !message) message = '3D is unavailable · Showing the activity monitor'
  else if (quiet && !message && data.alerts.length && !replay)
    message = data.alerts[0].name + ' · ' + data.alerts[0].label
  else if (quiet && !message && replay) message = 'Replay · ' + dateTime(now)
  if (e.textContent !== message) e.textContent = message
  e.hidden = !message
}
function setQuiet(v) {
  if (v) {
    closeDrawer()
    closeSessions()
  }
  quiet = v
  document.body.classList.toggle('quiet', v)
  $('quietExit').hidden = !v
  $('joystick').hidden = !!drawer || view !== 'walk' || v
  wake()
  updateSignals()
  banner()
}
function wake() {
  if (!quiet) return
  document.body.classList.add('moving')
  clearTimeout(quietTimer)
  quietTimer = setTimeout(() => document.body.classList.remove('moving'), 2200)
}
window.addEventListener('pointermove', wake)
$('quietExit').onclick = () => setQuiet(false)
function applyOptions() {
  app?.configure(opts)
  document.body.classList.toggle('noLabels', !opts.labels)
  document.body.classList.toggle('large', opts.large)
  try {
    localStorage.setItem('sidecar-preferences', JSON.stringify(opts))
  } catch {}
}
function labelAt(i, x, y, on, extra) {
  const w = extra || seats[i]
  const b = labels[i]
  if (extra && b.dataset.who !== extra.id) {
    b.dataset.who = extra.id
    b.innerHTML =
      '<b><span class="chip"></span>' + esc(extra.name) + '</b><span class="sub">On break</span>'
    b.title = 'Inspect ' + extra.name
  }
  const show =
    !!w &&
    on &&
    y > (compact.matches ? 64 : 82) &&
    y < innerHeight - 72 &&
    x > 0 &&
    x < innerWidth &&
    (!drawer || x < innerWidth - $('side').offsetWidth - 48)
  b.hidden = !show
  if (show) {
    const margin = Math.min(122, innerWidth * 0.145)
    const cx = Math.min(innerWidth - margin, Math.max(margin, x))
    b.style.transform =
      'translate3d(' + cx.toFixed(1) + 'px,' + (y - 10).toFixed(1) + 'px,0) translate(-50%,-100%)'
  }
}
function labelData() {
  labels.forEach((b, i) => {
    const w = seats[i]
    if (i > 2) return
    if (!w) {
      b.hidden = true
      return
    }
    const status = tag(w.mode),
      detail = w.detail ? ' · ' + w.detail : ''
    const line =
      compact.matches && innerWidth < 680
        ? w.label
        : w.label + (status === 'idle' && w.last ? ' · ' + ago(now - w.last) : detail)
    const html =
      '<b><span class="chip"></span>' + esc(w.name) + '</b><span class="sub">' + esc(line) + '</span>'
    b.dataset.state = status
    const title = 'Inspect ' + w.name + ' · ' + role(w) + ' · ' + line
    if (b.title !== title) {
      b.innerHTML = html
      b.title = title
    }
  })
  if (fallback) {
    updateHTML(
      $('fallback'),
      seats
        .map(
          (w, i) =>
            '<button data-worker="' +
            w.id +
            '" style="--color:' +
            colors[i] +
            '">' +
            icon('spark', 32) +
            '<b>' +
            w.name +
            '</b>' +
            esc(w.label) +
            '</button>',
        )
        .join(''),
    )
  }
}
function updateHTML(el, html) {
  if (el.__last !== html) {
    el.innerHTML = html
    el.__last = html
  }
}
function updateBrief() {
  const b = $('brief'),
    last = data.all[0],
    alert = data.alerts[0]
  b.hidden = !last || (!online && !replay) || !!replay || view === 'walk' || !!drawer || view === 'lounge'
  b.classList.toggle('warn', !!alert)
  if (b.hidden) return
  let text = '',
    time = '',
    ico = ''
  if (alert) {
    ico = 'alert'
    text = alert.name + ' · ' + alert.label
    time = 'Check Claude Code'
  } else if (data.working.length) {
    ico = 'activity'
    text =
      last.worker.name +
      ' · ' +
      action(last, last.worker.agent) +
      (hidden() || !last.file ? '' : ' · ' + last.file)
    time = data.working.length + ' working'
  } else {
    ico = 'moon'
    text = last.worker.mode === 'quiet' ? 'No recent updates' : 'Office quiet'
    time = 'Last event ' + ago(now - last.t)
  }
  updateHTML(
    b,
    icon(ico, 16) +
      '<span>' +
      esc(text) +
      '</span><em>· &nbsp;' +
      esc(time) +
      '</em>' +
      icon('right', 14),
  )
}
function trail() {
  const headline = hidden() ? 'Local session' : session?.title || session?.project || 'Claude Code'
  const summary =
    data.stats.calls +
    (data.stats.calls === 1 ? ' call · ' : ' calls · ') +
    data.stats.files +
    ' edited · ' +
    data.stats.errors +
    ' failed'
  const active = data.working.length
  const pulse = data.alerts[0]
  const mood = pulse
    ? pulse.name + ' · ' + pulse.label
    : active
      ? active + ' working'
      : data.all.length
        ? 'Office quiet'
        : 'Standing by'
  const recent = data.all[0]
  const when = recent ? ago(now - recent.t) : ''
  const info =
    '<span class="mobilePulse ' +
    (pulse ? 'warn' : active ? 'working' : '') +
    '">' +
    icon(pulse ? 'alert' : active ? 'activity' : 'moon', 15) +
    esc(mood) +
    '</span>'
  updateHTML(
    quick,
    '<div class="mobileState">' +
      info +
      '<span>' +
      (replay ? 'Replay · ' + stamp(now) : recent ? 'Last event ' + esc(when) : 'Claude Code') +
      '</span></div>' +
      '<button class="mobileTitle" data-do="sessions" ' +
      (source.single ? 'disabled' : '') +
      '><span class="clip">' +
      esc(headline) +
      '</span>' +
      (!source.single ? icon('down', 16) : '') +
      '</button>' +
      '<div class="mobileCounts"><span>' +
      icon('terminal', 14) +
      ' ' +
      data.stats.calls +
      (data.stats.calls === 1 ? ' call' : ' calls') +
      '</span><span>' +
      icon('file', 14) +
      ' ' +
      data.stats.files +
      ' edited</span><span>' +
      icon('alert', 14) +
      ' ' +
      data.stats.errors +
      ' failed</span></div>',
  )
  const history = data.all
    .slice(0, 8)
    .map(
      (e) =>
        '<button data-worker="' +
        e.worker.id +
        '"><span class="chip" style="--color:' +
        e.worker.accent +
        '"></span><b>' +
        esc(e.worker.name) +
        '</b><span class="clip">' +
        esc([action(e, e.worker.agent), hidden() ? '' : e.file].filter(Boolean).join(' · ')) +
        '</span><time>' +
        stamp(e.t) +
        '</time></button>',
    )
    .join('')
  updateHTML(
    $('trailContent'),
    '<div class="trailHead"><b class="clip">' +
      esc(headline) +
      '</b><small>' +
      esc(summary) +
      '</small></div>' +
      history,
  )
}
function updateNav() {
  document.body.dataset.view = view
  document.body.dataset.panel = drawer
  document.body.classList.toggle('playing', !!replay)
  camerasButton.classList.toggle('selected', drawer === 'cameras')
  camerasButton.classList.toggle('active', !drawer && (view !== 'office' || opts.angle === 'above'))
  $('joystick').hidden = !!drawer || view !== 'walk' || quiet
  for (const [id] of controls) {
    const button = $('nav-' + id)
    button.classList.toggle('active', view === id && !drawer)
    button.classList.toggle('selected', drawer === id || (drawer === 'desk' && id === 'team'))
    button.setAttribute('aria-pressed', String(view === id || drawer === id))
    button.disabled = fallback && ['walk', 'lounge', 'director'].includes(id)
  }
  $('walkHelp').hidden = view !== 'walk' || !!drawer
  $('live').classList.toggle('on', !replay)
  $('live').classList.toggle('off', !online || !!source.issue)
  $('live').classList.toggle('fresh', online && !!replay?.fresh)
  $('live').title = replay?.fresh
    ? 'New events are waiting · Return to live'
    : 'Follow live Claude Code sessions'
  document.body.classList.toggle('demo', !!replay?.session.demo)
  $('replay').querySelector('span').textContent = replay?.session.demo ? 'Demo' : 'Replay'
  updateSignals()
  $('liveText').textContent = !online ? 'Offline' : source.issue ? 'Waiting' : 'Live'
  $('live').setAttribute(
    'aria-label',
    replay?.fresh && online ? 'Live · New activity available' : $('liveText').textContent,
  )
  $('replay').classList.toggle('on', !!replay)
  $('live').setAttribute('aria-pressed', String(!replay))
  $('replay').setAttribute('aria-pressed', String(!!replay))
  $('replay').disabled = !session
  $('player').hidden = !replay
  $('selection').textContent = replay
    ? replay.session.demo
      ? 'Demo · Sample data'
      : 'Session replay'
    : pinned && session
      ? hidden()
        ? 'Pinned session'
        : session.title || session.project
      : 'Auto-follow'
  $('sessionTitle').textContent =
    session && !hidden() && (!pinned || replay) ? session.title || session.project : ''
  updateHTML($('select').querySelector('i'), icon(pinned && !replay ? 'pin' : 'folder', 18))
  $('select').classList.toggle('hasContext', !!$('sessionTitle').textContent)
  $('select').title =
    session && !hidden()
      ? 'Session · ' + (session.title || session.project)
      : 'Choose a Claude Code session'
}
function updatePanel(reset = false) {
  if (!drawer) return
  const outer = $('panelBody')
  const key =
    drawer +
    who +
    filter +
    reviewScope +
    (session?.id || '') +
    (drawer === 'settings' ? source.sessions.length + ':' + source.issue : '')
  if (key === panelKey && drawer === 'settings' && !reset) return
  const [title, html] =
    drawer === 'alerts'
      ? inboxPanel(inbox, {
          remote,
          single: source.single,
          now: Date.now(),
          online,
          notifications: permission(),
          preference: opts.notifications,
          permissionError,
        })
      : drawer === 'recap' && session
        ? recapPanel(report(), {
            mark: currentMark(),
            masked: hidden(),
            replaying: !!replay,
            undo: undoReview?.id === session.id,
            heading: sessionName(),
            online,
          })
        : panel(drawer, {
            data,
            now,
            session,
            opts: source.restricted ? { ...opts, masked: true } : opts,
            remote,
            locked: source.restricted,
            screen: display?.state(),
            touch: touch || compact.matches,
            online,
            count: source.sessions.length,
            issue: source.issue,
            who,
            filter,
            query: $('activityQuery').value,
            limit: eventLimit,
            replaying: !!replay,
          })
  $('logSearch').hidden = drawer !== 'activity' || !session
  $('activityQuery').placeholder = hidden() ? 'Find a worker or action' : 'Find a file, worker or action'
  $('panelTitle').textContent = title
  $('back').hidden = drawer !== 'desk'
  if (panelKey !== key || reset) outer.scrollTop = 0
  panelKey = key
  const scroll = outer.scrollTop
  // Avoid replacing a native selector while the user is interacting with it.
  if (!reset && drawer === 'alerts' && document.activeElement?.id === 'notifyLevel') return
  const focus = outer.contains(document.activeElement) ? document.activeElement : null
  const actionId = focus?.dataset?.do,
    scopeId = focus?.dataset?.scope
  updateHTML(outer, html)
  if (focus && !focus.isConnected && (actionId || scopeId))
    outer
      .querySelector(actionId ? '[data-do="' + actionId + '"]' : '[data-scope="' + scopeId + '"]')
      ?.focus({ preventScroll: true })
  outer.scrollTop = scroll
}
function render(force = false) {
  now = replay ? frameAt(replay).at : Date.now()
  const next =
    replay?.session || source.sessions.find((s) => s.id === pinned) || source.sessions[0] || null
  if (next?.id !== lastSession) {
    roster = new Roster()
    reviewScope = ''
    undoReview = null
    lastSession = next?.id
    if (drawer === 'desk') closeDrawer(false)
    if (pinned && next && next.id !== pinned) pinned = ''
  }
  session = next
  const key = [etag, online, session?.id, replay ? now : Math.floor(now / 1000), who, opts.masked].join()
  if (!force && lastContext === key) return
  lastContext = key
  inbox = overview(source.sessions, Date.now(), hidden())
  if (!$('sessions').hidden) updateSessionRows()
  data = session ? roster.build(session, now, replay ? now : Infinity, hidden()) : blank()
  const chosen = data.team.find((w) => w.id === who)
  const visible = data.team.slice(0, 3)
  if (chosen && drawer === 'desk' && !visible.includes(chosen)) visible[2] = chosen
  // Swapping order in the transcript must not make two busy workers swap desks.
  if (visible.length === 3 && (seats[1]?.id === visible[2].id || seats[2]?.id === visible[1].id)) {
    const left = visible[1]
    visible[1] = visible[2]
    visible[2] = left
  }
  seats = visible
  seats.forEach((w, i) => (w.accent = colors[i]))
  if (drawer === 'desk' && chosen && seats.indexOf(chosen) !== inspection)
    focusDesk(seats.indexOf(chosen))
  if (!online && !replay) {
    data.working = []
    data.alerts = []
    for (const w of data.team) {
      w.mode = 'quiet'
      w.label = 'Offline'
      w.detail = ''
    }
  }
  mini?.refresh({
    data,
    heading: sessionName(),
    now,
    inbox,
    online,
    mode: replay?.session.demo ? 'Demo' : replay ? 'Replay' : 'Live',
    reduced: opts.reduced,
  })
  app?.show(seats, data.tasks, data.stats, data.team, now)
  trail()
  updateNav()
  labelData()
  updateBrief()
  updatePanel()
  banner()
  const alert = data.alerts[0]
  if (!replay && alert && alerted !== alert.id + alert.last) {
    alerted = alert.id + alert.last
    notify(alert.name + ' · ' + alert.label + ' · Check Claude Code')
  }
  if (remote && !$('linkGate').hidden) return
  document.title =
    (replay
      ? replay.session.demo
        ? 'Demo'
        : 'Replay'
      : !online
        ? 'Offline'
        : inbox.attention.length
          ? inbox.attention[0].label +
            (inbox.attention.length > 1 ? ' (+' + (inbox.attention.length - 1) + ')' : '')
          : data.working.length
            ? data.working.length + ' working'
            : 'Office quiet') + ' · Sidecar'
}
let pending = false,
  nextPoll
function retryNow() {
  if (!document.hidden && !pending && !isClosed()) {
    clearTimeout(nextPoll)
    poll()
  }
}
document.addEventListener('visibilitychange', retryNow)
if (remote) {
  window.addEventListener('sidecar-retry', retryNow)
  window.addEventListener('online', retryNow)
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) retryNow()
  })
}
function clearRemote() {
  replay = null
  source = { sessions: [] }
  etag = ''
  pinned = ''
  seen = 0
  closeSessions()
  closeDrawer(false)
  $('sessions').replaceChildren()
  $('copySheet').close()
  $('copySheet').querySelector('textarea').value = ''
  updateHTML($('panelBody'), '')
  clearTimeout(noticeTimer)
  notice = ''
  online = false
}
async function poll() {
  if (pending || isClosed()) return
  if (document.hidden && remote) {
    nextPoll = setTimeout(poll, 4000)
    return
  }
  pending = true
  try {
    const r = await readState(etag)
    if (r.status !== 304) {
      if (!r.ok) throw Error('Local reader unavailable')
      const next = await r.json()
      const fixed = pinned && !replay?.session.demo
      const latest = fixed ? next.sessions.find((s) => s.id === pinned)?.last : next.sessions[0]?.last
      const previous = fixed ? source.sessions.find((s) => s.id === pinned)?.last : seen
      if (replay && latest > (previous || 0) && Date.now() - latest < 10000 && apiReady) {
        if (!replay.session.demo && (!replay.playing || replay.fresh)) {
          if (!replay.fresh) notify('New activity · Select Live to catch up')
          replay.fresh = true
        } else {
          replay = null
          if (!fixed) pinned = ''
          notify('New Claude Code activity · Back to live')
        }
      }
      seen = next.sessions[0]?.last || seen
      source = next
      if (!remote)
        popups.refresh(overview(next.sessions, Date.now(), true), Date.now(), opts.notifications)
      etag = r.headers.get('etag')
    }
    if (!online && drawer === 'settings') panelKey = ''
    online = true
  } catch {
    if (remote) {
      lost()
      clearRemote()
    }
    if (online) panelKey = ''
    online = false
  }
  try {
    if (!apiReady && !remote && location.hash === '#demo') {
      history.replaceState(null, '', '/')
      startDemo()
    }
    apiReady = true
    render()
    appReady()
  } finally {
    pending = false
    if (!isClosed()) nextPoll = setTimeout(poll, remote ? 2400 : 1700)
  }
}
function showSessions() {
  const el = $('sessions')
  if (!el.hidden) {
    closeSessions()
    return
  }
  closeDrawer()
  el.innerHTML =
    '<div class="sessionSearch">' +
    icon('search', 16) +
    '<input type="search" placeholder="Find a session" aria-label="Find a session" id="findSession" autocomplete="off" spellcheck="false" /><button class="round" id="dismissSessions" title="Close sessions" aria-label="Close sessions">' +
    icon('close', 17) +
    '</button></div>' +
    '<button data-session="" class="' +
    (!pinned ? 'current' : '') +
    '">' +
    icon('target', 18) +
    '<span class="clip"><b>Auto-follow</b><small>Follow the most recently active session</small></span>' +
    (!pinned ? icon('check', 17) : '') +
    '</button>' +
    (!remote
      ? '<button data-do="demo">' +
        icon('play', 17) +
        '<span class="clip"><b>Try the demo</b><small>Explore a sample session</small></span></button>'
      : '') +
    '<h3>Recent sessions</h3><div id="sessionRows"></div>'
  el.hidden = false
  $('findSession').oninput = updateSessionRows
  $('dismissSessions').onclick = closeSessions
  updateSessionRows()
  el.scrollTop = 0
  $('select').setAttribute('aria-expanded', 'true')
  if (!touch) $('findSession').focus({ preventScroll: true })
}
function closeSessions() {
  $('sessions').hidden = true
  $('sessions').replaceChildren()
  $('select').setAttribute('aria-expanded', 'false')
}
$('select').onclick = showSessions
$('sessions').onclick = (e) => {
  const el = e.target.closest('[data-session]')
  if (!el) return
  replay = null
  pinned = el.dataset.session
  closeSessions()
  render(true)
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#sessions,#select')) closeSessions()
})
let inspection = -1
function focusDesk(i) {
  inspection = i
  app?.mode('desk', i)
}
function openDrawer(key) {
  closeSessions()
  setQuiet(false)
  if (key === 'recap' && drawer !== 'recap') reviewScope = ''
  if (key !== 'desk') {
    who = ''
    back = ''
    inspection = -1
  }
  drawer = key
  $('activityQuery').value = ''
  eventLimit = 100
  filter = 'All'
  panelKey = ''
  $('side').hidden = false
  document.body.classList.add('drawer')
  if (['walk', 'director', 'lounge'].includes(view)) view = 'office'
  app?.drawer(true)
  if (drawer !== 'desk') app?.mode(drawer === 'board' ? 'board' : view)
  render(true)
}
function closeDrawer(draw = true) {
  if (!drawer) return
  drawer = ''
  who = ''
  inspection = -1
  back = ''
  $('activityQuery').value = ''
  $('side').hidden = true
  document.body.classList.remove('drawer')
  app?.drawer(false)
  app?.mode(view)
  if (draw) render(true)
}
function inspect(i) {
  const w = seats[i]
  if (w) showWorker(w.id)
}
function showWorker(id) {
  back = drawer === 'team' ? 'team' : ''
  who = id
  inspection = -1
  openDrawer('desk')
}
function navigate(id) {
  if (!id) return
  if (['team', 'board', 'activity', 'settings', 'cameras', 'alerts', 'recap'].includes(id)) {
    if (drawer === id) closeDrawer()
    else openDrawer(id)
    return
  }
  closeDrawer(false)
  closeSessions()
  view = id
  app?.mode(view)
  render(true)
}
$('activityQuery').oninput = () => {
  eventLimit = 100
  updatePanel(true)
}
$('dock').onclick = (e) => navigate(e.target.closest('[data-nav]')?.dataset.nav)
$('settings').onclick = () => navigate('settings')
$('alerts').onclick = () => navigate('alerts')
$('attention').onclick = () => navigate('alerts')
$('tryDemo').onclick = startDemo
$('brief').onclick = () => (data.alerts.length ? showWorker(data.alerts[0].id) : navigate('activity'))
$('close').onclick = () => closeDrawer()
$('back').onclick = () => openDrawer(back || 'team')
$('space').addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (b?.dataset.jump) jumpTo({ sessionId: b.dataset.jump, workerId: b.dataset.person })
  if (b?.dataset.replayAt) seekTo(Number(b.dataset.replayAt))
  if (b?.dataset.scope) {
    reviewScope = b.dataset.scope
    updatePanel(true)
  }
  if (b?.dataset.do === 'demo') startDemo()
  if (b?.dataset.do === 'history') openDrawer('activity')
  if (b?.dataset.do === 'more') {
    eventLimit += 100
    updatePanel()
  }
  if (b?.dataset.do === 'person-events') {
    openDrawer('activity')
    $('activityQuery').value = b.dataset.name
    updatePanel(true)
  }
  if (b?.dataset.do === 'mark') review()
  if (b?.dataset.do === 'undo-review') review(true)
  if (b?.dataset.do === 'copy') copyRecap()
  if (b?.dataset.do === 'alerts') navigate('alerts')
  if (b?.dataset.do === 'mini') {
    closeDrawer()
    mini?.toggle()
  }
  if (b?.dataset.worker) showWorker(b.dataset.worker)
  if (b?.dataset.filter) {
    filter = b.dataset.filter
    eventLimit = 100
    updatePanel(true)
  }
  if (b?.dataset.do === 'quiet') setQuiet(true)
  if (b?.dataset.do === 'sessions') showSessions()
  if (b?.dataset.do === 'phone') {
    closeDrawer()
    sharePhone?.()
  }
  if (b?.dataset.do === 'unlink') {
    clearTimeout(nextPoll)
    clearRemote()
    render(true)
    leave()
  }
  if (b?.dataset.camera) {
    const name = b.dataset.camera
    if (name === 'front' || name === 'above') {
      opts.angle = name
      applyOptions()
      navigate('office')
    } else navigate(name)
  }
})
$('panelBody').addEventListener('change', async (e) => {
  const el = e.target,
    key = el.dataset.option
  if (el.id === 'screenTime') {
    await display?.set(el.value)
    return
  }
  if (el.id === 'notifyLevel' && !remote) {
    const value = el.value
    el.disabled = true
    permissionError = value !== 'off' && !(await askAlerts())
    opts.notifications = permissionError ? 'off' : value
    if (opts.notifications === 'off') popups.close()
    el.disabled = false
    applyOptions()
    if (drawer === 'alerts') updatePanel(true)
    return
  }
  if (!Object.hasOwn(opts, key)) return
  opts[key] = el.type === 'checkbox' ? el.checked : el.value
  applyOptions()
  render(true)
})
function playControls() {
  if (!replay) return
  const p = $('play')
  updateHTML(p, icon(replay.playing ? 'pause' : 'play', 18))
  p.setAttribute('aria-label', replay.playing ? 'Pause' : 'Play')
  $('speed').textContent = replay.speed + '×'
  $('playTime').textContent = stamp(frameAt(replay).at)
  $('playTime').title = dateTime(frameAt(replay).at) + ' · Long gaps compressed'
  $('seek').value = Math.round((replay.position / replay.length) * 1000)
}
function toggleReplay() {
  if (replay) {
    replay = null
    render(true)
    return
  }
  if (!session) return
  replay = replayOf(session)
  playControls()
  notify('Replaying recorded events · Long gaps compressed', 3000)
  render(true)
}
$('replay').onclick = toggleReplay
$('live').onclick = () => {
  replay = null
  pinned = ''
  render(true)
}
function pause() {
  if (!replay) return
  if (replay.position >= replay.length) replay.position = 0
  replay.playing = !replay.playing
  playControls()
  render(true)
}
$('play').onclick = pause
$('seek').oninput = () => {
  if (!replay) return
  replay.position = (replay.length * Number($('seek').value)) / 1000
  playControls()
  render(true)
}
$('step').onclick = () => {
  if (!replay) return
  replay.playing = false
  replay.position = replay.frames.find((f) => f.clock > replay.position)?.clock ?? replay.length
  playControls()
  render(true)
}
$('speed').onclick = () => {
  if (replay) {
    replay.speed = replay.speed === 8 ? 0.5 : replay.speed * 2
    playControls()
  }
}
$('exitReplay').onclick = () => {
  replay = null
  render(true)
}
setInterval(() => {
  if (remote && (isClosed() || document.hidden || !$('linkGate').hidden)) return
  const ms = performance.now(),
    dt = Math.min(400, ms - lastRender)
  lastRender = ms
  if (replay?.playing && !document.hidden) {
    replay.position = Math.min(replay.length, replay.position + dt * replay.speed)
    if (replay.position >= replay.length) {
      if (replay.session.demo) replay.position = 0
      else replay.playing = false
    }
    playControls()
  }
  if (apiReady) render()
}, 110)
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notify('Use F11 for browser full screen')
  }
}
$('full').onclick = fullscreen
document.onfullscreenchange = () => {
  $('full').innerHTML = icon(document.fullscreenElement ? 'collapse' : 'expand')
}
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.repeat || document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') {
    if (quiet) setQuiet(false)
    else if (!$('sessions').hidden) closeSessions()
    else if (drawer) closeDrawer()
    else navigate('office')
    return
  }
  if (e.target.matches('input,select,textarea')) return
  if (e.key === '/') {
    e.preventDefault()
    if (drawer !== 'activity') openDrawer('activity')
    $('activityQuery').focus()
    return
  }
  if (e.code === 'KeyR') navigate('recap')
  if (e.code === 'KeyN') navigate('alerts')
  if (e.code === 'KeyM') mini?.toggle()
  if (e.code === 'KeyO') {
    navigate('office')
    opts.angle = opts.angle === 'above' ? 'front' : 'above'
    applyOptions()
  }
  if (e.code === 'KeyH') setQuiet(!quiet)
  if (e.code === 'KeyF') fullscreen()
  if (e.code === 'Space' && replay && !e.target.matches('button:focus-visible')) {
    pause()
    e.preventDefault()
  }
  if (['1', '2', '3'].includes(e.key)) inspect(Number(e.key) - 1)
})
const head = document.querySelector('.panelHead')
let down
head.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || e.target.closest('button')) return
  down = e.clientY
  head.setPointerCapture(e.pointerId)
})
head.addEventListener('pointermove', (e) => {
  if (down == null) return
  $('side').style.transform = 'translateY(' + Math.max(0, e.clientY - down) + 'px)'
})
for (const name of ['pointerup', 'pointercancel'])
  head.addEventListener(name, (e) => {
    if (down != null && name === 'pointerup' && e.clientY - down > 70) closeDrawer()
    down = null
    $('side').style.removeProperty('transform')
  })
poll()
try {
  const { office } = await import('./office.js')
  app = office($('scene'), {
    label: labelAt,
    hover: (i) => labels.forEach((b, n) => b.classList.toggle('lit', i === (n > 2 ? n + 1 : n))),
    inspect,
    worker: showWorker,
    blank() {
      if (quiet) setQuiet(false)
      else closeDrawer()
    },
    board: () => navigate('board'),
  })
  $('scene').addEventListener('webglcontextlost', () =>
    notify('Graphics connection lost · Reload the window'),
  )
} catch (e) {
  console.error(e)
  fallback = true
  $('scene').hidden = true
  $('fallback').hidden = false
}
sceneReady = true
applyOptions()
render(true)
appReady()
