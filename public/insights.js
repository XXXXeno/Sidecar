import { activeModes, action, status, dateTime, writes } from './model.js'

const levels = ['input', 'error', 'working', 'quiet', 'idle', 'off']
const rank = (item) => levels.indexOf(item.mode)
const byPriority = (a, b) => rank(a) - rank(b) || b.t - a.t
const checks = new Map([
  ['Test', 'Tests'],
  ['Build', 'Build'],
  ['Lint', 'Lint'],
])
export const countLabel = (n, noun, plural = noun + 's') => n + ' ' + (n === 1 ? noun : plural)

// Look at each worker's newest record without rebuilding every session's full roster.
export function overview(sessions, now, masked = false) {
  const attention = [],
    list = [],
    tips = []
  sessions.forEach((s, i) => {
    const name = masked ? 'Session ' + (i + 1) : s.title || s.project || 'Claude Code'
    const project = masked || !s.title ? '' : s.project
    const workers = s.workers
      .map((w) => {
        const e = w.events.at(-1)
        const state = status(w.events, now, w.agent)
        const item = {
          name,
          project,
          sessionId: s.id,
          workerId: w.id,
          agent: w.agent,
          t: e?.t || 0,
          kind: e?.kind,
          mode: activeModes.has(state.mode) ? 'working' : state.mode,
          label: state.label,
        }
        if (item.mode === 'input' || item.mode === 'error') attention.push(item)
        tips.push(item)
        return item
      })
      .sort(byPriority)
    if (!workers.length) return
    const active = workers.filter((w) => w.mode === 'working').length
    const lead = workers[0]
    const label = lead.mode === 'working' && active > 1 ? active + ' working' : lead.label
    const activeWorker = workers.find((w) => w.mode === 'working')
    list.push({
      ...lead,
      label,
      t: s.last,
      active,
      activeId: activeWorker?.workerId,
      size: workers.length,
    })
  })
  return {
    attention: attention.sort(byPriority),
    list,
    tips,
    working: list.filter((s) => s.active > 0).map((s) => ({ ...s, workerId: s.activeId })),
  }
}

// Notifications are based on new live observations only. A replay or switching
// between sessions must never make an old question look like a new one.
export function newSignals(previous, current, now) {
  if (!previous) return []
  const seen = new Map(previous.tips.map((item) => [item.workerId, item]))
  const fresh = []
  for (const item of current.tips) {
    const prior = seen.get(item.workerId)
    if (
      !item.t ||
      item.t < now - 60000 ||
      item.t > now + 30000 ||
      (prior && (prior.t > item.t || (prior.t === item.t && prior.kind === item.kind)))
    )
      continue
    if (item.mode === 'input' || item.mode === 'error') fresh.push(item)
    else if (item.kind === 'done' && !item.agent && prior && prior.kind !== 'done') fresh.push(item)
  }
  return fresh.sort(byPriority)
}

// Only opaque stream IDs, numeric timestamps and counts are kept on this display.
// Counting records tied at the cut makes two events at the same millisecond distinct.
export function checkpoint(all) {
  if (!all.length) return null
  const t = all[0].t
  return { t, count: all.filter((e) => e.t === t).length }
}
export function afterCheckpoint(all, mark) {
  if (!mark) return []
  const tied = all.filter((e) => e.t === mark.t).length
  const length = all.findIndex((e) => e.t <= mark.t)
  return length < 0 ? all : all.slice(0, length + Math.max(0, tied - mark.count))
}
export function readMarks(storage) {
  try {
    const stored = JSON.parse(storage.getItem('sidecar-reviews') || '[]')
    return new Map(
      stored
        .filter(
          ([id, mark]) =>
            /^[a-f0-9]{16}$/.test(id) &&
            Number.isSafeInteger(mark?.t) &&
            mark.t > 0 &&
            Number.isSafeInteger(mark.count) &&
            mark.count > 0,
        )
        .slice(-40),
    )
  } catch {
    return new Map()
  }
}
export function saveMark(storage, marks, id, mark) {
  marks.delete(id)
  if (mark) marks.set(id, mark)
  while (marks.size > 40) marks.delete(marks.keys().next().value)
  try {
    storage.setItem('sidecar-reviews', JSON.stringify([...marks]))
    return true
  } catch {
    return false
  }
}

export function recap(data, scope, mark, at) {
  let items = data.all
  const request = items.findIndex((e) => e.kind === 'request' && !e.worker.agent)
  if ((scope === 'since' && !mark) || (scope === 'request' && request < 0)) scope = 'recent'
  if (scope === 'since') items = afterCheckpoint(items, mark)
  if (scope === 'request') items = items.slice(0, request + 1)
  if (scope === '15m') items = items.filter((e) => e.t > at - 15 * 60000)
  const files = new Map(),
    outcomes = new Map(),
    failures = [],
    people = new Set()
  let plus = 0,
    minus = 0,
    calls = 0,
    edits = 0,
    replies = 0
  for (const e of items) {
    people.add(e.worker.id)
    if (e.kind === 'call' || (e.kind === 'question' && e.tool)) calls++
    if (e.kind === 'error') failures.push(e)
    if (e.kind === 'done' && !e.worker.agent) replies++
    if (e.kind === 'ok' && writes.has(e.tool) && (e.fileId || e.file)) {
      const key = e.fileId || e.file
      if (!files.has(key))
        files.set(key, { file: e.file, t: e.t, names: new Set(), plus: 0, minus: 0, edits: 0 })
      const file = files.get(key)
      file.names.add(e.worker.name)
      file.edits++
      edits++
      file.plus += e.plus || 0
      plus += e.plus || 0
      file.minus += e.minus || 0
      minus += e.minus || 0
    }
    if (checks.has(e.tool) && (e.kind === 'ok' || e.kind === 'error')) {
      if (!outcomes.has(e.tool))
        outcomes.set(e.tool, { label: checks.get(e.tool), last: e.kind, t: e.t, ok: 0, error: 0 })
      outcomes.get(e.tool)[e.kind]++
    }
  }
  const start = scope === 'since' ? mark.t : scope === '15m' ? at - 15 * 60000 : items.at(-1)?.t
  const partial = data.team.some(
    (w) => w.partial && (scope === 'recent' || (w.events.length && w.events[0].t > start)),
  )
  return {
    items,
    scope,
    canRequest: request >= 0,
    start,
    partial,
    people: people.size,
    calls,
    replies,
    files: [...files.values()],
    checks: [...outcomes.values()],
    failures,
    plus,
    minus,
    edits,
  }
}
export const scopes = {
  since: 'Since review',
  request: 'Latest request',
  '15m': '15 min',
  recent: 'Recent',
}
export function checkLine(check) {
  return (
    check.label +
    ' · Latest ' +
    (check.last === 'ok' ? 'succeeded' : 'failed') +
    ' · ' +
    check.ok +
    ' succeeded, ' +
    check.error +
    ' failed'
  )
}
export function recapText(r, name, masked) {
  const lines = [
    'Sidecar · ' + (masked ? 'Local session' : name),
    scopes[r.scope] + (r.start ? ' · ' + dateTime(r.start) : ''),
    [
      countLabel(r.calls, 'tool call'),
      countLabel(r.edits, 'edit'),
      countLabel(r.files.length, 'file'),
      countLabel(r.failures.length, 'failure'),
    ].join(' · '),
  ]
  if (r.plus || r.minus) lines.push('Recorded patches · +' + r.plus + ' / −' + r.minus)
  for (const c of r.checks) lines.push(checkLine(c))
  if (!masked)
    for (const f of r.files)
      lines.push(
        '• ' +
          f.file +
          ' · ' +
          [...f.names].join(', ') +
          (f.plus || f.minus ? ' · +' + f.plus + ' / −' + f.minus : ''),
      )
  if (r.failures.length)
    lines.push('Last failure · ' + action(r.failures[0]) + ' · ' + dateTime(r.failures[0].t))
  if (r.partial) lines.push('Some earlier activity falls outside the loaded history.')
  return lines.join('\n')
}
