export const writes = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit'])
const reads = new Set([
  'Read',
  'Grep',
  'Glob',
  'LS',
  'WebSearch',
  'WebFetch',
  'ToolSearch',
  'TaskList',
  'TaskGet',
])
const cmds = new Set(['Test', 'Build', 'Bash', 'PowerShell', 'Git', 'Lint'])
const gerunds = {
  Read: 'Reading',
  Grep: 'Searching code',
  Glob: 'Finding files',
  LS: 'Listing files',
  WebSearch: 'Searching web',
  WebFetch: 'Opening page',
  ToolSearch: 'Finding tools',
  Edit: 'Editing',
  MultiEdit: 'Editing',
  Write: 'Writing',
  NotebookEdit: 'Editing notebook',
  Agent: 'Delegating',
  Task: 'Delegating',
  Test: 'Testing',
  Build: 'Building',
  Git: 'Using Git',
  Lint: 'Linting',
  Bash: 'Running command',
  PowerShell: 'Running command',
  TaskCreate: 'Adding task',
  TaskUpdate: 'Updating task',
  TodoWrite: 'Planning',
  EnterPlanMode: 'Planning',
  StructuredOutput: 'Preparing result',
  Skill: 'Using skill',
  AskUserQuestion: 'Asking a question',
  ExitPlanMode: 'Plan review',
  Integration: 'Using integration',
}
const past = {
  Read: 'Read',
  Edit: 'Edited',
  MultiEdit: 'Edited',
  NotebookEdit: 'Edited',
  Write: 'Wrote',
  StructuredOutput: 'Result ready',
  Agent: 'Agent returned',
  Task: 'Agent returned',
  AskUserQuestion: 'Answer received',
  ExitPlanMode: 'Plan review resolved',
  TodoWrite: 'Plan updated',
  Bash: 'Command finished',
  PowerShell: 'Command finished',
  Test: 'Test command succeeded',
  Build: 'Build command succeeded',
  Lint: 'Lint command succeeded',
  Tool: 'Tool returned',
  SubagentHandback: 'Work returned',
}
const aliases = [
  'Claude',
  'Scout',
  'Pixel',
  'Nova',
  'Pip',
  'Echo',
  'Orbit',
  'Remy',
  'Finn',
  'Clover',
  'Jet',
  'Ember',
  'Luna',
  'Indigo',
  'Dash',
  'Ziggy',
  'Willow',
  'Ivy',
  'Comet',
  'Sunny',
]
export const colors = ['#ffa267', '#62dfc8', '#bba3ff', '#ff97aa', '#f8c86c']
export const activeModes = new Set(['think', 'talk', 'read', 'command', 'work'])
export const alertModes = new Set(['input', 'error'])
export function ago(ms) {
  if (ms < 4000) return 'now'
  for (const [n, unit] of [
    [86400000, 'd'],
    [3600000, 'h'],
    [60000, 'm'],
    [1000, 's'],
  ])
    if (ms >= n) return Math.floor(ms / n) + unit + ' ago'
  return 'now'
}
export function duration(ms) {
  const n = Math.round(ms / 1000)
  return n >= 3600
    ? Math.floor(n / 3600) + 'h ' + Math.floor((n / 60) % 60) + 'm'
    : n >= 60
      ? Math.floor(n / 60) + 'm ' + (n % 60) + 's'
      : n + 's'
}
export const stamp = (t) =>
  new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
export const dateTime = (t) =>
  new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
export function role(w) {
  if (!w.agent) return 'Claude Code'
  return (
    {
      'general-purpose': 'General agent',
      'workflow-subagent': 'Workflow agent',
      'web-fetch': 'Web reader',
    }[w.role] ||
    w.role ||
    'Subagent'
  )
}
export function action(e, agent = false) {
  switch (e.kind) {
    case 'request':
      return agent ? 'Task received' : 'Request received'
    case 'think':
      return 'Processing'
    case 'talk':
      return 'Responding'
    case 'call':
      return gerunds[e.tool] || 'Using ' + e.tool
    case 'ok':
      return past[e.tool] || e.tool + ' returned'
    case 'error':
      return (
        { API: 'Request failed', Tool: 'Tool failed', Test: 'Test command failed' }[e.tool] ||
        e.tool + ' failed'
      )
    case 'background':
      return 'Started in background'
    case 'permission':
      return 'Permission requested'
    case 'idle':
      return 'Ready for input'
    case 'question':
      return e.tool === 'ExitPlanMode' ? 'Plan needs review' : 'Question asked'
    case 'done':
      return agent ? 'Task returned' : 'Reply finished'
    default:
      return 'Working'
  }
}
export function status(events, now, agent) {
  const last = events.at(-1),
    elapsed = last ? now - last.t : Infinity
  const out = (mode, label, detail = '') => ({ mode, label, detail })
  if (!last) return out('off', 'Standing by')
  if (['done', 'idle'].includes(last.kind)) return out('idle', agent ? 'Done' : 'Idle')
  if (['question', 'permission'].includes(last.kind) && elapsed < 1800000)
    return out(
      'input',
      last.kind === 'permission'
        ? 'Needs permission'
        : last.tool === 'ExitPlanMode'
          ? 'Review plan'
          : 'Needs input',
    )
  if (elapsed >= 120000) return out('quiet', 'No update')
  if (last.kind === 'error') return out('error', action(last, agent), last.file)
  if (last.kind === 'call')
    return out(
      reads.has(last.tool) ? 'read' : cmds.has(last.tool) ? 'command' : 'work',
      action(last, agent),
      last.file,
    )
  if (last.kind === 'ok' && elapsed < 4800) return out('work', action(last, agent), last.file)
  if (last.kind === 'talk') return out('talk', 'Responding')
  return out('think', 'Processing')
}
export function summarize(events) {
  const files = new Map(),
    tasks = new Map()
  let errors = 0,
    calls = 0,
    tests = 0,
    commands = 0,
    plus = 0,
    minus = 0
  for (const e of events) {
    if (e.kind === 'call' || (e.kind === 'question' && e.tool)) calls++
    if (e.kind === 'error') errors++
    if (e.kind === 'ok' && writes.has(e.tool) && (e.file || e.fileId)) {
      files.set(e.fileId || e.file, e.file || 'Edited file')
      plus += e.plus || 0
      minus += e.minus || 0
    }
    if (['ok', 'error'].includes(e.kind) && e.tool === 'Test') tests++
    if (['ok', 'error'].includes(e.kind) && cmds.has(e.tool)) commands++
    if (e.reset) tasks.clear()
    for (const task of e.tasks || []) {
      if (task.status === 'deleted') tasks.delete(task.id)
      else
        tasks.set(task.id, {
          ...task,
          status: task.status || tasks.get(task.id)?.status || 'pending',
          subject: task.subject || tasks.get(task.id)?.subject || 'Task ' + task.id,
        })
    }
  }
  return {
    calls,
    errors,
    commands,
    tests,
    plus,
    minus,
    files: [...files.values()],
    tasks: [...tasks.values()],
  }
}
// Each worker keeps its display name while activity changes the order of the roster.
export class Roster {
  constructor() {
    this.aliases = new Map()
  }
  build(session, now, at = Infinity, masked = false) {
    const all = []
    const team = session.workers.map((w, i) => {
      if (!this.aliases.has(w.id)) this.aliases.set(w.id, this.aliases.size)
      const index = this.aliases.get(w.id)
      const name = aliases[index] || 'Agent ' + index
      const source = w.events.filter((e) => e.t <= at)
      const s = summarize(source)
      const events = masked ? source.map(({ file, subject, tasks, ...e }) => e) : source
      const current = status(events, now, w.agent)
      const member = {
        ...w,
        masked,
        events,
        ...s,
        ...current,
        name,
        index,
        accent: colors[index % colors.length],
        last: events.at(-1)?.t || 0,
      }
      for (const event of events) all.push({ ...event, worker: member })
      if (masked) {
        member.project = 'Local project'
        member.title = ''
        member.role = w.agent ? 'Subagent' : 'Claude'
        member.detail = ''
        member.files = member.files.map((_, i) => 'File ' + (i + 1))
        member.tasks = member.tasks.map((t, i) => ({ ...t, subject: 'Task ' + (i + 1) }))
      }
      return member
    })
    const rank = (w) =>
      w.mode === 'input'
        ? 4
        : activeModes.has(w.mode)
          ? 3
          : w.mode === 'error'
            ? 2
            : w.mode === 'off'
              ? 0
              : 1
    const [main, ...agents] = team
    agents.sort((a, b) => rank(b) - rank(a) || b.last - a.last || a.index - b.index)
    const ordered = [main, ...agents]
    all.reverse().sort((a, b) => b.t - a.t)
    const stats = { files: 0, calls: 0, errors: 0, tests: 0, plus: 0, minus: 0 }
    const tasks = [],
      changed = new Set()
    for (const w of ordered) {
      for (const task of w.tasks) tasks.push({ ...task, who: w.name })
      for (const k of ['calls', 'errors', 'tests', 'plus', 'minus']) stats[k] += w[k]
      for (const e of w.events)
        if (e.kind === 'ok' && writes.has(e.tool) && (e.fileId || e.file)) changed.add(e.fileId || e.file)
    }
    stats.files = changed.size
    if (!tasks.length) {
      // If no explicit task list exists, the board shows observed worker handoffs.
      for (const w of ordered) {
        if (w.mode === 'off') continue
        tasks.push({
          subject: w.name + ' · ' + w.label,
          who: w.name,
          status: w.mode === 'idle' ? 'completed' : activeModes.has(w.mode) ? 'in_progress' : 'pending',
          inferred: true,
        })
      }
    }
    return {
      team: ordered,
      all,
      stats,
      tasks,
      working: team.filter((w) => activeModes.has(w.mode)),
      alerts: team.filter((w) => alertModes.has(w.mode)),
    }
  }
}
export function replayOf(session) {
  const times = Array.from(new Set(session.workers.flatMap((w) => w.events.map((e) => e.t)))).sort(
    (a, b) => a - b,
  )
  let clock = 0
  const frames = times.map((at, i) => {
    if (i) clock += Math.max(600, Math.min(2900, (at - times[i - 1]) * 0.28))
    return { at, clock }
  })
  return { frames, length: clock + 2500, session, position: 0, playing: true, speed: 1 }
}
export function frameAt(replay) {
  return replay.frames.findLast((f) => f.clock <= replay.position) || replay.frames[0]
}
