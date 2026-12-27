import test from 'node:test'
import assert from 'node:assert/strict'
import { accept, newStream, snapshot } from '../monitor/events.js'
import { status, summarize, Roster, replayOf, frameAt } from '../public/model.js'
const t = Date.parse('2026-01-01T00:00:00Z')
function row(type, parts, offset = 0, extra = {}) {
  return {
    type,
    timestamp: new Date(t + offset).toISOString(),
    cwd: 'C:\\Users\\secret-user\\studio',
    message: { content: parts },
    ...extra,
  }
}
function call(name, id, input = {}, offset = 0) {
  return row('assistant', [{ type: 'tool_use', name, id, input }], offset)
}
function done(id, offset, err = false, result = {}) {
  return row(
    'user',
    [{ type: 'tool_result', tool_use_id: id, is_error: err, content: 'private result' }],
    offset,
    { toolUseResult: result },
  )
}
function parse(...records) {
  const s = newStream('a')
  for (const r of records) accept(s, r)
  return snapshot(s)
}
test('the monitor never serializes raw text, hidden reasoning, commands, diffs or paths', () => {
  const stream = parse(
    row('user', 'private user prompt'),
    row('assistant', [{ type: 'thinking', thinking: 'private reasoning' }], 100),
    call('Bash', 'cmd', { command: 'npm run test -- private command' }, 200),
    done('cmd', 300, false, { stdout: 'private stdout', stderr: 'private stderr' }),
    call(
      'Edit',
      'file',
      {
        file_path: 'C:\\Users\\secret-user\\studio\\src\\test.ts',
        old_string: 'private',
        new_string: 'private new',
      },
      400,
    ),
    done('file', 500, false, {
      structuredPatch: [{ lines: [' context', '-private', '+private new', '+private again'] }],
    }),
    row('assistant', [{ type: 'text', text: 'private answer' }], 600),
  )
  assert.doesNotMatch(JSON.stringify(stream), /private|secret-user|src|npm run|Users/)
  assert.equal(stream.events[2].tool, 'Test')
  assert.equal(stream.project, 'studio')
  const summary = summarize(stream.events)
  assert.deepEqual(summary.files, ['test.ts'])
  assert.equal(summary.tests, 1)
  assert.equal(summary.plus, 2)
  assert.equal(summary.minus, 1)
  assert.equal(summary.errors, 0)
})
test('overlapping tool calls are correlated by ID and only successes count as edits', () => {
  const result = parse(
    call('Edit', 'a', { file_path: 'api/main.ts' }),
    call('Write', 'b', { file_path: 'src/main.ts' }, 10),
    call('Write', 'c', { file_path: 'nope.txt' }, 20),
    done('c', 25, true),
    done('b', 50),
    done('a', 200),
  )
  assert.equal(result.events[4].duration, 40)
  assert.equal(result.events[5].duration, 200)
  const stats = summarize(result.events)
  assert.equal(stats.calls, 3)
  assert.equal(stats.errors, 1)
  assert.deepEqual(stats.files, ['main.ts', 'main.ts'])
  assert.equal(summarize(parse(call('Write', 'a', { file_path: 'src/test.ts' })).events).files.length, 0)
})
test('recognizes the session lifecycle, including no-update and unanswered questions', () => {
  const doneReply = row('assistant', [], 3000, {
    message: { content: [{ type: 'text', text: 'hi' }], stop_reason: 'end_turn' },
  })
  const doneTurn = parse(doneReply)
  assert.equal(status(doneTurn.events, t + 1e6, false).mode, 'idle')
  const question = call('AskUserQuestion', 'q')
  assert.equal(status(parse(question).events, t + 5000).mode, 'input')
  assert.equal(status(parse(question).events, t + 1800001).mode, 'quiet')
  assert.equal(status(parse(question, done('q', 10000)).events, t + 11000).mode, 'work')
  assert.equal(status(parse(call('Read', 'r')).events, t + 120000).mode, 'quiet')
  assert.equal(status(parse(call('Read', 'r'), done('r', 300, true)).events, t + 300).mode, 'error')
  assert.equal(status([], t).mode, 'off')
})
test('completed workflow output and subagent handbacks stop activity', () => {
  const worker = parse(call('StructuredOutput', 's'), { ...done('s', 10), toolEndsTurn: true })
  assert.equal(status(worker.events, t + 25, true).label, 'Done')
  const other = parse(call('SubagentHandback', 'b'), done('b', 100))
  assert.equal(status(other.events, t + 25, true).label, 'Done')
})
test('only successful task changes affect the project board', () => {
  const stream = parse(
    call('TaskCreate', 'c', { subject: 'Write tests' }),
    done('c', 2, false, { task: { id: '8' } }),
    call('TaskUpdate', 'u', { taskId: '8', status: 'in_progress' }, 3),
    done('u', 4),
    call('TaskUpdate', 'v', { taskId: '8', status: 'completed' }, 5),
    done('v', 6, true),
  )
  assert.deepEqual(summarize(stream.events).tasks, [
    { id: '8', subject: 'Write tests', status: 'in_progress' },
  ])
  const todo = parse(
    call('TodoWrite', 't', { todos: [{ content: 'Test', status: 'completed' }] }),
    done('t', 1),
  )
  assert.equal(summarize(todo.events).tasks[0].subject, 'Test')
})
test('renaming a task does not reset its progress', () => {
  const s = parse(
    call('TaskUpdate', 'start', { taskId: '7', subject: 'Old', status: 'in_progress' }),
    done('start', 2),
    call('TaskUpdate', 'edit', { taskId: '7', subject: 'New' }, 3),
    done('edit', 4),
  )
  assert.deepEqual(summarize(s.events).tasks, [{ id: '7', subject: 'New', status: 'in_progress' }])
})
test('recognizes additional test tools, failure codes and build commands without exposing command lines', () => {
  const s = parse(
    call('PowerShell', 'a', { command: 'Invoke-Pester private' }),
    done('a', 10, false, { exitCode: -1 }),
    call('Bash', 'b', { command: 'pnpm run build' }, 11),
    done('b', 13),
    call('Bash', 'c', { command: 'echo npm test' }, 14),
    call('Bash', 'd', { command: 'cargo clippy' }, 15),
  )
  assert.deepEqual(
    s.events.map((e) => e.tool),
    ['Test', 'Test', 'Build', 'Build', 'Bash', 'Lint'],
  )
  assert.equal(s.events[1].kind, 'error')
  assert.doesNotMatch(JSON.stringify(s), /Invoke-Pester|private|pnpm|echo|clippy/)
})
test('replay is chronological, compresses gaps, and does not expose future edits', () => {
  const main = parse(call('Edit', 'w', { file_path: 'secret.js' }), done('w', 300000))
  const session = { workers: [main] },
    roster = new Roster()
  const replay = replayOf(session)
  assert.equal(frameAt(replay).at, t)
  assert.ok(replay.length < 10000)
  assert.equal(roster.build(session, t, t).stats.files, 0)
  replay.position = replay.length
  assert.equal(frameAt(replay).at, t + 300000)
  const masked = roster.build(session, t + 300000, t + 300000, true)
  assert.equal(masked.stats.files, 1)
  assert.deepEqual(masked.team[0].files, ['File 1'])
  assert.equal(masked.team[0].title, '')
  assert.doesNotMatch(JSON.stringify(masked), /secret\.js/)
})
test('out-of-order timestamps are sorted and memory stays bounded', () => {
  const rows = Array.from({ length: 420 }, (_, i) => call('Read', 'r' + i, {}, 420 - i))
  const state = parse(...rows)
  assert.equal(state.events.length, 240)
  assert.equal(state.partial, true)
  assert.equal(state.events[0].t, t + 1)
  assert.equal(state.events.at(-1).t, t + 240)
})
