import { icon } from './icons.js'
import { esc, tag } from './panels.js'
import { action, ago, dateTime, stamp } from './model.js'
import { countLabel, scopes } from './insights.js'

const delta = (item) =>
  item.plus || item.minus
    ? '<span class="delta"><b>+' + item.plus + '</b><b>−' + item.minus + '</b></span>'
    : ''
const title = (name) => '<h3>' + esc(name) + '</h3>'
function moment(t, image, main, sub, kind = '', extra = '') {
  return (
    '<button class="row moment ' +
    kind +
    '" data-replay-at="' +
    t +
    '" title="Replay from ' +
    esc(stamp(t)) +
    '"><i>' +
    icon(image, 16) +
    '</i><span class="flex"><b>' +
    esc(main) +
    '</b><small>' +
    esc(sub) +
    '</small></span>' +
    extra +
    icon('replay', 15) +
    '</button>'
  )
}
function metric(text, n, style = '') {
  return '<div class="' + style + '"><b>' + n + '</b><small>' + text + '</small></div>'
}

export function recapPanel(r, { mark, masked, replaying, undo, heading, online }) {
  const selected = (scope) =>
    r.scope === scope ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'
  const filters = Object.entries(scopes)
    .filter(([id]) => (id === 'since' ? mark && !replaying : id === 'request' ? r.canRequest : true))
    .map(([id, label]) => '<button data-scope="' + id + '"' + selected(id) + '>' + label + '</button>')
    .join('')
  const since =
    r.scope === 'since'
      ? 'Reviewed through ' + stamp(mark.t)
      : r.scope === 'recent'
        ? 'Loaded session history'
        : r.start
          ? 'From ' + dateTime(r.start)
          : ''
  const range =
    '<div class="recapRange">' +
    icon('clock', 14) +
    '<span>' +
    esc(since) +
    (replaying ? ' · Replay' : '') +
    '</span></div>'
  const top =
    '<strong class="recapName">' +
    esc(heading) +
    '</strong><div class="filters scopes">' +
    filters +
    '</div>' +
    range
  const showUndo =
    undo && !replaying
      ? '<button class="undo" data-do="undo-review">' + icon('replay', 14) + ' Undo review</button>'
      : ''
  const markButton =
    online && !replaying && r.items.length
      ? '<button class="primary" data-do="mark">' + icon('check', 16) + ' Mark reviewed</button>'
      : ''
  const copyButton = r.items.length
    ? '<button class="primary secondary" data-do="copy">' + icon('copy', 16) + ' Copy recap</button>'
    : ''
  const actions = '<div class="recapActions">' + markButton + copyButton + '</div>' + showUndo
  if (!r.items.length) {
    return [
      'Recap',
      top +
        '<div class="clearBox"><i>' +
        icon(r.scope === 'since' ? 'check' : 'clock', 28) +
        '</i><strong>' +
        (r.scope === 'since' ? 'You’re caught up' : 'No activity in this range') +
        '</strong><p>' +
        (r.scope === 'since'
          ? 'New activity will appear here. Your review point stays on this display.'
          : 'Choose Recent to see all loaded events.') +
        '</p>' +
        showUndo +
        '</div>',
    ]
  }
  const stats =
    '<div class="metrics recapCounts">' +
    metric('Tool calls', r.calls) +
    metric('Files edited', r.files.length) +
    metric('Failures', r.failures.length, r.failures.length ? 'hasErrors' : '') +
    '</div>'
  const checks = r.checks
    .map((c) =>
      moment(
        c.t,
        c.last === 'ok' ? 'check' : 'alert',
        c.label + ' · Latest ' + (c.last === 'ok' ? 'succeeded' : 'failed'),
        c.ok + ' succeeded · ' + c.error + ' failed',
        c.last === 'ok' ? 'good' : 'fail',
      ),
    )
    .join('')
  const files = masked
    ? '<p>Names are hidden on this display.</p>'
    : r.files
        .map((f) =>
          moment(
            f.t,
            'file',
            f.file || 'Edited file',
            [...f.names].join(', ') + ' · ' + countLabel(f.edits, 'edit'),
            'edited',
            delta(f),
          ),
        )
        .join('')
  const failures = r.failures
    .slice(0, 6)
    .map((e) =>
      moment(
        e.t,
        'alert',
        action(e),
        e.worker.name + ' · ' + stamp(e.t) + (e.file && !masked ? ' · ' + e.file : ''),
        'fail',
      ),
    )
    .join('')
  const caption =
    '<p class="recapCaption">' +
    countLabel(r.people, 'worker') +
    ' · ' +
    countLabel(r.edits, 'confirmed edit') +
    ' · ' +
    countLabel(r.replies, 'reply', 'replies') +
    '</p>'
  const cta =
    r.checks.length || r.files.length || failures
      ? '<p class="assist">Tap a row to replay that moment.</p>'
      : ''
  return [
    'Recap',
    top +
      stats +
      caption +
      actions +
      (r.partial
        ? '<p class="partialNote">Earlier activity was trimmed. Counts cover the loaded events.</p>'
        : '') +
      (checks ? title('Check results') + checks : '') +
      (r.files.length
        ? '<div class="splitHeading">' + title('Confirmed edits') + delta(r) + '</div>' + files
        : '') +
      (failures ? title('Recent failures') + failures : '') +
      cta +
      '<button class="primary secondary showLog" data-do="history">' +
      icon('activity', 16) +
      ' View activity</button>',
  ]
}

function openItem(item, now, alert = false) {
  const mode = alert ? item.mode : item.active ? 'working' : item.mode
  const image = alert ? (item.mode === 'input' ? 'bell' : 'alert') : 'activity'
  const sub = [
    alert ? (item.agent ? 'Subagent' : 'Claude') : item.project,
    item.t ? ago(now - item.t) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    '<button class="member signal" data-jump="' +
    esc(item.sessionId) +
    '" data-person="' +
    esc(item.workerId) +
    '" data-status="' +
    tag(mode === 'working' ? 'work' : mode) +
    '"><span class="badge">' +
    icon(image, 18) +
    '</span><span class="clip"><b>' +
    esc(item.name) +
    '</b><small>' +
    esc(sub) +
    '</small></span><span class="status">' +
    esc(alert ? item.label : item.active + ' working') +
    '</span>' +
    icon('right', 15) +
    '</button>'
  )
}
export function inboxPanel(
  info,
  { remote, single, now, online, notifications, preference, permissionError },
) {
  const { attention, working } = info
  const needs = attention.filter((a) => a.mode === 'input')
  const errors = attention.filter((a) => a.mode === 'error')
  const rows = (list, active = false) => list.map((a) => openItem(a, now, !active)).join('')
  const summary = single
    ? 'Watching the latest session shared by your PC.'
    : 'Watching ' +
      countLabel(info.list.length, 'recent session') +
      '. Select a worker to inspect their desk.'
  const status = !online
    ? '<div class="notice">Disconnected. Waiting for your PC.</div>'
    : attention.length
      ? (needs.length ? title('Waiting for you · ' + needs.length) + rows(needs) : '') +
        (errors.length ? title('Recent failures · ' + errors.length) + rows(errors) : '') +
        '<p class="assist">Respond in Claude Code. Failures can clear after a retry.</p>'
      : '<div class="allGood">' + icon('check', 16) + ' No prompts or failures waiting</div>'
  const prefs = remote
    ? '<p>Keep this tab open for live alerts. Desktop notifications are available on your PC.</p>'
    : notifications === 'unavailable'
      ? '<p>This browser supports in-app alerts only.</p>'
      : '<div class="option pushOption"><label for="notifyLevel">Desktop alerts</label><select id="notifyLevel">' +
        [
          ['off', 'Off'],
          ['prompts', 'Questions only'],
          ['issues', 'Questions & errors'],
          ['all', 'Include finished replies'],
        ]
          .map(
            ([k, v]) =>
              '<option value="' + k + '"' + (k === preference ? ' selected' : '') + '>' + v + '</option>',
          )
          .join('') +
        '</select></div><p>Alerts omit names and task text. Keep a Sidecar window open.</p>' +
        (notifications === 'denied'
          ? '<p class="partialNote">Notifications are blocked in this browser. The bell still shows alerts here.</p>'
          : permissionError
            ? '<p class="partialNote">Notifications are off. Allow them in this browser to get desktop alerts.</p>'
            : '')
  return [
    'Alerts',
    '<p class="inboxScope">' +
      esc(summary) +
      '</p>' +
      status +
      (online && working.length ? title('Working now') + rows(working, true) : '') +
      title('On this display') +
      prefs,
  ]
}

export function sessionRows(info, pinned, query = '') {
  const search = query.trim().toLowerCase()
  const rows = info.list.filter((s) =>
    (s.name + ' ' + s.project + ' ' + s.label).toLowerCase().includes(search),
  )
  return (
    rows
      .map((s) => {
        const sub = [s.project, dateTime(s.t), countLabel(s.size, 'worker')].filter(Boolean).join(' · ')
        const on = pinned === s.sessionId
        const state = s.mode === 'working' ? 'working' : tag(s.mode)
        return (
          '<button class="' +
          (on ? 'current' : '') +
          '" data-session="' +
          esc(s.sessionId) +
          '">' +
          icon(on ? 'check' : 'folder', 17) +
          '<span class="clip"><b>' +
          esc(s.name) +
          '</b><small>' +
          esc(sub) +
          '</small></span><span class="status" data-status="' +
          state +
          '">' +
          esc(s.label) +
          '</span></button>'
        )
      })
      .join('') ||
    '<div class="empty">' + (search ? 'No matching sessions.' : 'No session records yet.') + '</div>'
  )
}
