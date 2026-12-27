import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { once } from 'node:events'
import { Library } from '../monitor/library.js'
import { serve } from '../server.js'

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecar-tests-'))
  const base = path.join(dir, 'repo')
  fs.mkdirSync(base)
  t.after(() => {
    if (path.dirname(dir) === os.tmpdir() && path.basename(dir).startsWith('sidecar-tests-'))
      fs.rmSync(dir, { recursive: true, force: true })
  })
  const main = path.join(base, 'session.jsonl')
  return { dir, base, main, lib: new Library(dir) }
}
const event = (time, tool) =>
  JSON.stringify({
    type: 'assistant',
    timestamp: new Date(time).toISOString(),
    cwd: 'C:\\Sandbox\\kit',
    message: {
      content: [{ type: 'tool_use', name: tool, id: 'tool' + time, input: { file_path: 'src/file.ts' } }],
    },
  })
const now = Date.now()
test('group normal and nested workflow workers, ignore journal and other non-transcripts', (t) => {
  const { base, main, lib } = fixture(t)
  fs.writeFileSync(main, event(now, 'Agent') + '\n')
  const agents = path.join(base, 'session', 'subagents'),
    wf = path.join(agents, 'workflows', 'wf_0123')
  fs.mkdirSync(wf, { recursive: true })
  fs.writeFileSync(path.join(agents, 'agent-1.jsonl'), event(now + 1, 'Edit') + '\n')
  fs.writeFileSync(
    path.join(agents, 'agent-1.meta.json'),
    JSON.stringify({ agentType: 'Explore', description: 'Read project' }),
  )
  fs.writeFileSync(path.join(wf, 'agent-2.jsonl'), event(now + 2, 'Read') + '\n')
  fs.writeFileSync(path.join(wf, 'journal.jsonl'), event(now + 8, 'Bash') + '\n')
  const state = lib.scan()
  assert.equal(state.sessions.length, 1)
  const s = state.sessions[0]
  assert.equal(s.workers.length, 3)
  assert.equal(s.last, now + 2)
  assert.equal(s.workers[1].events[0].tool, 'Read')
  assert.equal(s.workers[2].role, 'Explore')
  assert.equal(s.workers[2].title, 'Read project')
  assert.ok(!JSON.stringify(s).includes(base))
})
test('incremental reader handles partial lines, newlines, invalid JSON, and rotation', (t) => {
  const { lib, main } = fixture(t)
  const start = event(now, 'Edit'),
    next = event(now + 1, 'Read')
  fs.writeFileSync(main, start + '\n' + next.slice(0, 15))
  const snapshot = lib.scan(),
    rev = lib.revision
  assert.equal(snapshot.sessions[0].workers[0].events.length, 1)
  lib.scan()
  assert.equal(lib.revision, rev)
  fs.appendFileSync(main, next.slice(15))
  assert.equal(lib.scan().sessions[0].workers[0].events.length, 2)
  fs.appendFileSync(main, '\n{malformed}\n' + event(now + 2, 'Write') + '\n')
  assert.equal(lib.scan().sessions[0].workers[0].events.length, 3)
  fs.writeFileSync(main, event(now + 3, 'Bash') + '\n')
  assert.equal(lib.scan().sessions[0].workers[0].events.length, 1)
  fs.unlinkSync(main)
  assert.deepEqual(lib.scan().sessions, [])
})
test('bounded tail skips oversized lines, catches a new session and ignores metadata-only touches', (t) => {
  const { lib, base, main } = fixture(t)
  fs.writeFileSync(main, 'X'.repeat(10 * 1024 * 1024) + '\n' + event(now, 'Read') + '\n')
  const w = lib.scan().sessions[0].workers[0]
  assert.ok(w.partial)
  assert.equal(w.events[0].tool, 'Read')
  fs.writeFileSync(path.join(base, 'work.jsonl'), event(now + 2, 'Edit'))
  fs.appendFileSync(main, JSON.stringify({ type: 'ai-title', aiTitle: 'A new title' }) + '\n')
  assert.equal(lib.scan().sessions[0].last, now + 2)
  assert.equal(lib.scan().sessions[1].title, 'A new title')
})
test('permission notification never becomes an approval and is cleared by later records', (t) => {
  const { lib, main } = fixture(t)
  fs.writeFileSync(main, event(now, 'Edit') + '\n')
  lib.notify('session', 'permission', now + 400)
  assert.equal(lib.scan().sessions[0].workers[0].events.at(-1).kind, 'permission')
  lib.notify('session', 'approve', now + 410)
  assert.equal(lib.scan().sessions[0].workers[0].events.at(-1).kind, 'permission')
  fs.appendFileSync(main, event(now + 900, 'Read') + '\n')
  assert.equal(lib.scan().sessions[0].workers[0].events.at(-1).tool, 'Read')
})
test('reports a missing Claude Code folder and recovers when the folder appears', (t) => {
  const { dir } = fixture(t)
  const root = path.join(dir, 'new'),
    lib = new Library(root)
  assert.equal(lib.scan().issue, 'missing')
  fs.mkdirSync(root)
  assert.deepEqual(lib.scan().sessions, [])
  assert.equal(lib.scan().issue, undefined)
})
test('loopback server enforces the static allowlist and cross-origin checks, uses conditional refreshes', async (t) => {
  const { dir, main } = fixture(t)
  fs.writeFileSync(main, event(now, 'Edit') + '\n')
  const server = serve({ port: 0, root: dir })
  await once(server, 'listening')
  t.after(() => server.close())
  assert.equal(server.address().address, '127.0.0.1')
  const root = 'http://127.0.0.1:' + server.address().port
  const get = (route, headers = {}) => fetch(root + route, { headers })
  assert.equal((await get('/')).status, 200)
  assert.equal((await get('/server.js')).status, 404)
  assert.equal((await get('/%2e%2e%2fserver.js')).status, 404)
  assert.equal((await get('/state')).status, 403)
  assert.equal(
    (await get('/state', { 'X-Sidecar': 'office', origin: 'https://example.org' })).status,
    403,
  )
  const first = await get('/state', { 'X-Sidecar': 'office' })
  assert.equal(first.status, 200)
  assert.equal((await first.json()).sessions.length, 1)
  const second = await get('/state', {
    'X-Sidecar': 'office',
    'If-None-Match': first.headers.get('etag'),
  })
  assert.equal(second.status, 304)
  const post = await fetch(root + '/signal', {
    method: 'POST',
    body: '{}',
    headers: { origin: root, 'X-Sidecar': 'notification' },
  })
  assert.equal(post.status, 403)
})
