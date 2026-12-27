import assert from 'node:assert/strict'
import test from 'node:test'
import {
  overview,
  newSignals,
  checkpoint,
  afterCheckpoint,
  readMarks,
  saveMark,
  recap,
  recapText,
} from '../public/insights.js'
import { demoSession } from '../public/demo.js'
import { Roster, replayOf, frameAt } from '../public/model.js'
import { inboxPanel, recapPanel, sessionRows } from '../public/review.js'

const at = 2_000_000
const mainId = '1322abff145ab867'
const session = (kind, t = at, extra = []) => ({
  id: mainId,
  title: 'Secret title',
  project: 'Secret project',
  last: t,
  workers: [{ id: mainId, events: [{ kind, t }] }, ...extra],
})
test('the inbox includes off-screen workers, ranks questions first and forgets resolved alerts', () => {
  const w = [
    { id: 'b', agent: true, events: [{ kind: 'question', t: at - 65000 }] },
    { id: 'c', agent: true, events: [{ kind: 'call', tool: 'Read', t: at - 100 }] },
  ]
  const before = overview([session('error', at, w)], at)
  assert.deepEqual(
    before.attention.map((a) => a.workerId),
    ['b', mainId],
  )
  assert.equal(before.working[0].active, 1)
  assert.equal(before.list[0].label, 'Needs input')
  assert.equal(overview([session('error', at, w)], at + 120000).attention.length, 1)
  w[0].events.push({ kind: 'ok', t: at + 11000 })
  assert.equal(overview([session('done', at, w)], at + 120000).attention.length, 0)
})
test('only fresh live changes qualify for alerts, never startup or repeated polls', () => {
  const before = overview([session('question', at - 5000)], at)
  const after = overview(
    [session('done', at, [{ id: 'a', agent: true, events: [{ kind: 'done', t: at }] }])],
    at,
  )
  assert.deepEqual(newSignals(null, before, at), [])
  assert.deepEqual(newSignals(before, before, at), [])
  assert.deepEqual(
    newSignals(before, after, at).map((s) => s.workerId),
    [mainId],
  )
  assert.deepEqual(
    newSignals(after, overview([session('permission', at + 200)], at + 200), at + 200).map((a) => a.kind),
    ['permission'],
  )
  assert.deepEqual(newSignals(overview([], at), overview([session('error', at - 62000)], at), at), [])
})
test('review boundaries include new events with the same timestamp', () => {
  const rows = [
    { t: at, n: 2 },
    { t: at, n: 1 },
    { t: at - 1, n: 0 },
  ]
  const mark = checkpoint(rows)
  assert.deepEqual(afterCheckpoint(rows, mark), [])
  const newer = [{ t: at + 1, n: 4 }, { t: at, n: 3 }, ...rows]
  assert.deepEqual(
    afterCheckpoint(newer, mark).map((e) => e.n),
    [4, 3],
  )
  assert.deepEqual(afterCheckpoint(newer.slice(0, 1), mark), [newer[0]])
  assert.deepEqual(afterCheckpoint([{ t: 1 }], mark), [])
  assert.equal(checkpoint([]), null)
})
test('review points are bounded, survive reload and need no writable storage', () => {
  const storage = {
    getItem() {
      return this.raw
    },
    setItem(k, v) {
      this.raw = v
    },
  }
  const m = readMarks(storage)
  for (let i = 0; i < 55; i++) saveMark(storage, m, String(i).padStart(16, '0'), { t: at + i, count: 1 })
  saveMark(storage, m, mainId, { t: at, count: 3 })
  assert.equal(readMarks(storage).size, 40)
  assert.deepEqual(readMarks(storage).get(mainId), { t: at, count: 3 })
  assert.equal(saveMark(null, m, mainId, null), false)
  assert.equal(m.has(mainId), false)
  assert.equal(readMarks(null).size, 0)
  storage.raw = 'not JSON'
  assert.equal(readMarks(storage).size, 0)
})
test('recap groups edits, separates test failures from later successes and respects replay time', () => {
  const s = demoSession(at),
    roster = new Roster()
  const full = recap(roster.build(s, at), 'request', null, at)
  assert.equal(full.files.length, 4)
  assert.equal(full.edits, 5)
  assert.equal(full.plus, 93)
  assert.equal(full.minus, 18)
  assert.equal(full.replies, 1)
  assert.equal(full.checks.find((c) => c.label === 'Tests').last, 'ok')
  assert.equal(full.checks.find((c) => c.label === 'Tests').error, 1)
  assert.equal(full.failures.length, 1)
  const atFail = s.workers[2].events.find((e) => e.kind === 'error').t
  const data = roster.build(s, atFail, atFail)
  const early = recap(data, 'recent', null, atFail)
  assert.equal(early.files.length, 3)
  assert.equal(early.checks.length, 1)
  assert.equal(early.checks[0].last, 'error')
  const later = recap(roster.build(s, at), 'since', checkpoint(data.all), at)
  assert.equal(later.failures.length, 0)
  assert.equal(later.edits, 2)
  assert.equal(later.checks.length, 2)
  assert.equal(recap(data, '15m', null, at + 901000).items.length, 0)
  const replay = replayOf(s)
  replay.position = replay.frames.find((f) => f.at === atFail).clock
  assert.equal(frameAt(replay).at, atFail)
})
test('masked recap, clipboard text, session search and alert views exclude descriptive labels', () => {
  const sample = demoSession(at)
  const masked = new Roster().build(sample, at, Infinity, true)
  const summary = recap(masked, 'request', null, at)
  assert.equal(summary.files.length, 4)
  const info = overview([session('question')], at, true)
  const outputs = [
    recapPanel(summary, { heading: 'Local session', masked: true, online: true })[1],
    recapText(summary, 'Secret project', true),
    sessionRows(info, ''),
    inboxPanel(info, { remote: true, single: true, online: true, now: at })[1],
  ]
  assert.doesNotMatch(outputs.join(''), /Secret|gallery|\.ts[x]?|\.css/i)
  assert.match(sessionRows(info, '', 'Secret'), /No matching/)
  assert.match(sessionRows(info, '', 'needs input'), /Session 1/)
})
test('worker calls and errors never become confirmed changes or executable markup', () => {
  const s = session('request')
  s.workers[0].events.push(
    { kind: 'call', tool: 'Edit', file: '<img src=x>', t: at + 1 },
    { kind: 'error', tool: 'Edit', file: '<img src=x>', t: at + 2 },
  )
  const r = recap(new Roster().build(s, at + 3), 'request', null, at + 3)
  assert.equal(r.files.length, 0)
  assert.equal(r.failures.length, 1)
  const html = recapPanel(r, { heading: '<script>Title</script>', online: true })[1]
  assert.doesNotMatch(html, /<img|<script>/)
  assert.match(html, /&lt;img/)
})
