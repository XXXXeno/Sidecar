import { icon } from './icons.js'
import { screenTimes } from './display.js'
import { dateTime, ago, stamp, duration, action, role, alertModes, activeModes, writes } from './model.js'
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export const tag = (mode) =>
  activeModes.has(mode) ? 'working' : mode === 'error' ? 'error' : mode === 'input' ? 'alert' : 'idle'
const note = (str, id = 'alert') => '<div class="notice">' + icon(id, 18) + esc(str) + '</div>'
const row = (text, sub, ico = 'clock', css = '', suffix = '', at = null) =>
  (at
    ? '<button data-replay-at="' + at + '" title="Replay from ' + esc(stamp(at)) + '" class="moment row '
    : '<div class="row ') +
  css +
  '"><i>' +
  icon(ico, 17) +
  '</i><div class="flex"><b>' +
  esc(text) +
  '</b>' +
  (sub ? '<small>' + esc(sub) + '</small>' : '') +
  '</div>' +
  suffix +
  (at ? icon('replay', 14) + '</button>' : '</div>')
const empty = (str) => '<p>' + esc(str) + '</p>'
const h = (s) => '<h3>' + esc(s) + '</h3>'
const metrics = (items) =>
  '<div class="metrics">' +
  items.map(([k, v]) => '<div><b>' + esc(v) + '</b><small>' + esc(k) + '</small></div>').join('') +
  '</div>'
function member(w, now) {
  return (
    '<button class="member" data-worker="' +
    w.id +
    '" style="--color:' +
    w.accent +
    '"><span class="avatar">' +
    w.name[0] +
    '</span><span class="clip"><b>' +
    w.name +
    '</b><small>' +
    esc(role(w)) +
    (w.last ? ' · ' + ago(now - w.last) : '') +
    '</small></span><span class="status" data-status="' +
    tag(w.mode) +
    '">' +
    esc(w.label) +
    '</span>' +
    icon('right', 15) +
    '</button>'
  )
}
function delta(item) {
  return item.plus || item.minus
    ? '<span class="delta" title="Added and removed lines in recorded patches"><b>+' +
        (item.plus || 0) +
        '</b><b>−' +
        (item.minus || 0) +
        '</b></span>'
    : ''
}
function events(list, hidden, solo = false, max = 100) {
  if (!list.length) return empty('No matching events in this window.')
  return list
    .slice(0, max)
    .map((e) => {
      const ok = e.kind === 'ok' || e.kind === 'done',
        error = e.kind === 'error',
        ask = e.kind === 'question' || e.kind === 'permission'
      const ico =
        error || ask ? 'alert' : ok ? 'check' : e.file ? 'file' : e.kind === 'call' ? 'terminal' : 'spark'
      const extra = [
        solo ? '' : e.worker.name,
        hidden ? '' : e.file || e.subject,
        e.duration >= 1000 ? duration(e.duration) : '',
      ].filter(Boolean)
      const time = delta(e) + '<time title="' + esc(dateTime(e.t)) + '">' + stamp(e.t) + '</time>'
      return row(
        action(e, e.worker.agent),
        extra.join(' · '),
        ico,
        ok ? 'good' : error ? 'fail' : '',
        time,
        e.t,
      )
    })
    .join('')
}
function changed(all, hidden) {
  const map = new Map()
  for (const e of all)
    if (writes.has(e.tool) && e.kind === 'ok' && e.file) {
      const key = e.fileId || e.file
      if (!map.has(key)) map.set(key, { ...e, plus: 0, minus: 0 })
      const item = map.get(key)
      item.plus += e.plus || 0
      item.minus += e.minus || 0
    }
  if (hidden) return empty('File names are hidden in privacy mode.')
  if (!map.size) return empty('No confirmed edits in this window.')
  return [...map.values()]
    .map((e) => row(e.file, e.worker.name + ' · ' + dateTime(e.t), 'file', '', delta(e)))
    .join('')
}
function settings(opts, online, count, unavailable, remote, touch, locked, screen) {
  function choice(key, name, values, selected = opts[key]) {
    return (
      '<div class="option"><label for="' +
      key +
      '">' +
      name +
      '</label><select id="' +
      key +
      '" data-option="' +
      key +
      '">' +
      Object.entries(values)
        .map(
          ([id, v]) =>
            '<option value="' + id + '" ' + (selected === id ? 'selected' : '') + '>' + v + '</option>',
        )
        .join('') +
      '</select></div>'
    )
  }
  function toggle(key, name) {
    return (
      '<div class="option"><label for="pref-' +
      key +
      '">' +
      name +
      '</label><input type="checkbox" id="pref-' +
      key +
      '" data-option="' +
      key +
      '" ' +
      (opts[key] ? 'checked' : '') +
      '></div>'
    )
  }
  return (
    h('Office') +
    choice('angle', 'Office camera', { front: 'Front row', above: 'Overhead' }) +
    choice('time', 'Lighting', { auto: 'Local time', day: 'Daylight', dusk: 'Sunset', night: 'Night' }) +
    choice('quality', 'Graphics', {
      eco: 'Eco · 20 fps',
      balanced: 'Balanced · 30 fps',
      sharp: 'High · 60 fps',
    }) +
    (touch
      ? ''
      : empty(
          'These frame rates apply while watching. Camera controls follow your display’s refresh rate.',
        )) +
    toggle('labels', 'Nameplates') +
    toggle('large', 'Large labels') +
    toggle('reduced', 'Reduce motion') +
    toggle('conserve', 'Save power when idle') +
    (screen
      ? choice('screenTime', 'Keep screen awake', screenTimes, String(screen.minutes)) +
        '<p id="screenState" role="status">' +
        esc(screen.message) +
        '</p>'
      : '') +
    (locked
      ? empty('The PC has hidden project names, file names and task text.')
      : toggle('masked', 'Privacy mode')) +
    empty('Privacy mode hides file names, session titles, task text and custom roles on screen.') +
    '<button class="primary" data-do="quiet">' +
    icon('eye', 16) +
    ' Ambient view</button>' +
    (remote
      ? h('Phone connection') +
        row(
          online ? 'Connected to your PC' : 'Disconnected',
          'Read-only · Local Wi-Fi',
          'phone',
          online ? 'good' : 'fail',
        ) +
        empty(
          'Keep this tab open. If the link ends, open Phone in Sidecar on your PC and scan another code in Camera.',
        ) +
        '<button class="primary" data-do="unlink">' +
        icon('close', 16) +
        ' Disconnect phone</button>'
      : '<button class="primary" data-do="mini">' +
        icon('mini', 17) +
        ' Toggle mini monitor</button>' +
        '<button class="primary" data-do="phone">' +
        icon('phone', 17) +
        ' Connect phone</button>' +
        h('Local connection') +
        row(
          !online
            ? 'Disconnected'
            : unavailable === 'missing'
              ? 'Waiting for Claude Code'
              : unavailable
                ? 'Could not read logs'
                : count
                  ? 'Claude Code · Watching'
                  : 'Waiting for activity',
          online
            ? count + (count === 1 ? ' recent session' : ' recent sessions') + ' · local only'
            : 'Reopen Sidecar on this PC to reconnect.',
          'activity',
          online && !unavailable ? 'good' : 'fail',
        ) +
        empty(
          'Sidecar reads recent Claude Code records on this PC. Counts cover the loaded window of each transcript. A quiet desk means no new event was recorded for two minutes.',
        ) +
        '') +
    '<button class="primary" data-do="alerts">' +
    icon('bell', 16) +
    ' Alerts' +
    (remote ? '' : ' & notifications') +
    '</button>' +
    (!remote
      ? '<button class="primary secondary" data-do="demo">' + icon('play', 16) + ' Try the demo</button>'
      : '') +
    h('Attention signals') +
    empty(
      'Questions and tool failures come from the session log. Permission popups need the optional notification hook in the README. Respond inside Claude Code.',
    ) +
    (touch
      ? h('Touch controls') +
        empty(
          'Tap a worker to inspect their desk. Pinch to zoom or swipe to orbit. In Walk, move with the left thumbstick and drag anywhere else to look. Swipe down on a panel title to dismiss it.',
        )
      : h('Keyboard shortcuts') +
        '<div class="shortcuts">' +
        [
          ['1 – 3', 'Inspect a visible desk'],
          ['W A S D', 'Move in Walk mode'],
          ['← ↑ ↓ →', 'Look around in Walk mode'],
          ['Space', 'Pause or resume replay'],
          ['O', 'Switch overhead view'],
          ['R', 'Recap recent work'],
          ['N', 'See live alerts'],
          ['/', 'Search recent activity'],
          ['M', 'Toggle mini monitor'],
          ['H', 'Hide or show controls'],
          ['F', 'Toggle full screen'],
          ['Esc', 'Return to the office'],
        ]
          .map(([a, b]) => '<kbd>' + a + '</kbd>' + b)
          .join('') +
        '</div>')
  )
}
export function panel(key, ctx) {
  const { data, now, session, opts, online, count, issue, who, filter, replaying } = ctx
  if (key === 'settings')
    return [
      'Settings',
      settings(opts, online, count, issue, ctx.remote, ctx.touch, ctx.locked, ctx.screen),
    ]
  if (key === 'cameras')
    return [
      'Views',
      [
        ['front', 'home', 'Front row', 'Overview of the office'],
        ['above', 'board', 'Overhead', 'Look down on the desks'],
        ['walk', 'walk', 'Walk', 'Use the joystick and drag to look'],
        ['director', 'film', 'Director', 'Follow the team automatically'],
        ['lounge', 'coffee', 'Lounge', 'Visit workers on break'],
      ]
        .map(
          ([id, ico, name, hint]) =>
            '<button class="member cameraChoice" data-camera="' +
            id +
            '"><span class="badge">' +
            icon(ico) +
            '</span><span class="clip"><b>' +
            name +
            '</b><small>' +
            hint +
            '</small></span>' +
            icon('right', 15) +
            '</button>',
        )
        .join('') +
        '<button class="primary" data-do="quiet">' +
        icon('eye', 16) +
        ' Ambient view</button>',
    ]
  if (!session)
    return [
      'Claude Code',
      empty('Start a Claude Code session on your PC. The office will pick it up automatically.') +
        (!ctx.remote
          ? '<button data-do="demo" class="primary">' + icon('play', 16) + ' Try the demo</button>'
          : ''),
    ]
  const { team, all, stats, tasks, working } = data
  const heading =
    '<strong>' +
    esc(opts.masked ? 'Local session' : session.title || session.project) +
    '</strong>' +
    empty(
      [
        opts.masked ? '' : session.title ? session.project : '',
        replaying ? 'Replay' : all.length ? 'Last event ' + dateTime(all[0].t) : 'Waiting',
      ]
        .filter(Boolean)
        .join(' · '),
    )
  const partial = team.some((w) => w.partial)
  const footer = partial
    ? h('About these counts') +
      empty(
        'Counts cover the recent records loaded on your PC. Large transcripts and tool payloads are trimmed locally.',
      )
    : ''
  if (key === 'team')
    return [
      'Team · ' + team.length,
      heading +
        metrics([
          ['Working', working.length],
          ['Agents', team.length - 1],
          ['Alerts', data.alerts.length],
        ]) +
        team.map((w) => member(w, now)).join('') +
        h('Desk assignments') +
        empty(
          'Claude has the center desk. The two side desks prioritize agents that need input or are working. Select anyone to bring them into view. Names are local nicknames.',
        ),
    ]
  if (key === 'board') {
    const inferred = tasks.some((t) => t.inferred)
    const done = tasks.filter((t) => t.status === 'completed').length
    const progress =
      !inferred && tasks.length
        ? '<div class="completion"><span>' +
          done +
          ' of ' +
          tasks.length +
          ' tasks complete</span><progress max="' +
          tasks.length +
          '" value="' +
          done +
          '" aria-label="Completed tasks"></progress></div>'
        : ''
    const grouped = ['in_progress', 'pending', 'completed']
      .map((state, j) => {
        const filtered = tasks.filter((t) => t.status === state)
        if (!filtered.length) return ''
        return (
          h(
            [inferred ? 'Working' : 'In progress', inferred ? 'Open' : 'To do', 'Done'][j] +
              ' · ' +
              filtered.length,
          ) +
          filtered
            .map((t) =>
              row(
                t.subject || 'Untitled task',
                t.inferred ? '' : t.who,
                ['activity', 'clock', 'check'][j],
                j === 2 ? 'good' : '',
              ),
            )
            .join('')
        )
      })
      .join('')
    return [
      'Project board',
      heading +
        metrics([
          ['Tool calls', stats.calls],
          ['Files edited', stats.files],
          ['Test runs', stats.tests],
        ]) +
        (inferred
          ? empty('No task list recorded. Showing worker status instead.')
          : empty('From successful Claude task and to-do tool calls.')) +
        progress +
        grouped +
        h('Confirmed file edits') +
        delta(stats) +
        changed(all, opts.masked) +
        footer,
    ]
  }
  if (key === 'activity') {
    const limit = ctx.limit || 100
    const terms = (ctx.query || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
    const shown = all
      .filter(
        (e) =>
          filter === 'All' ||
          (filter === 'Edits' && writes.has(e.tool)) ||
          (filter === 'Tests' && e.tool === 'Test') ||
          (filter === 'Errors' && e.kind === 'error'),
      )
      .filter((e) => {
        if (!terms.length) return true
        const text = [
          e.worker.name,
          e.tool,
          action(e, e.worker.agent),
          e.kind,
          opts.masked ? '' : e.file,
          opts.masked ? '' : e.subject,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return terms.every((term) => text.includes(term))
      })
    const buttons = ['All', 'Edits', 'Tests', 'Errors']
      .map(
        (f) =>
          '<button data-filter="' + f + '" class="' + (filter === f ? 'on' : '') + '">' + f + '</button>',
      )
      .join('')
    return [
      'Activity',
      heading +
        '<div class="filters">' +
        buttons +
        '</div>' +
        empty('Newest first · ' + Math.min(limit, shown.length) + ' of ' + shown.length + ' events') +
        (shown.length ? '<p class="assist">Select an event to replay that moment.</p>' : '') +
        events(shown, opts.masked, false, limit) +
        (shown.length > limit
          ? '<button class="primary secondary" data-do="more">Show ' +
            Math.min(100, shown.length - limit) +
            ' older events</button>'
          : '') +
        footer,
    ]
  }
  const w = team.find((t) => t.id === who) || team[0]
  const list = all.filter((e) => e.worker === w)
  const last = list[0]
  const explanation =
    w.mode === 'quiet'
      ? 'No new records for two minutes. Claude may still be busy.'
      : w.mode === 'input'
        ? 'Check Claude Code for a prompt.'
        : w.mode === 'error'
          ? 'A tool or request failed. Claude may retry.'
          : ''
  const status =
    '<div class="row"><span class="badge" style="--color:' +
    w.accent +
    '">' +
    icon('spark') +
    '</span><div class="flex"><strong data-status="' +
    tag(w.mode) +
    '">' +
    esc(w.label) +
    '</strong><small>' +
    esc([role(w), w.model].filter(Boolean).join(' · ')) +
    '</small></div></div>'
  const lastAt = last ? dateTime(last.t) + ' · ' + ago(now - last.t) : 'Waiting for the first event.'
  const info =
    w.last && w.events.length > 1
      ? empty('Recorded span ' + duration(w.last - w.events[0].t) + (w.partial ? ' · recent window' : ''))
      : ''
  return [
    w.name,
    status +
      (explanation ? note(explanation) : '') +
      h(w.agent ? 'Assignment' : 'Session') +
      '<strong>' +
      esc(w.title || w.project) +
      '</strong>' +
      empty(lastAt) +
      info +
      metrics([
        ['Tool calls', w.calls],
        ['Files edited', w.files.length],
        ['Failures', w.errors],
      ]) +
      h('Latest events') +
      events(list, opts.masked, true, 8) +
      (list.length
        ? '<button class="primary secondary" data-do="person-events" data-name="' +
          esc(w.name) +
          '">' +
          icon('activity', 16) +
          ' All activity for ' +
          esc(w.name) +
          '</button>'
        : '') +
      h('Confirmed file edits') +
      delta(w) +
      changed(list, opts.masked) +
      footer,
  ]
}
