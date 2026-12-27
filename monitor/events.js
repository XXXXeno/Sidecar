import { createHash } from 'node:crypto'
import path from 'node:path'

// Convert transcript records at the boundary. No text/command/tool output is passed through.
const clean = (v, n = 96) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, n)
    : ''
export const base = (v) => clean(typeof v === 'string' ? v.split(/[\\/]/).filter(Boolean).pop() : '', 72)
const tools = new Set(
  'Bash PowerShell Edit Write MultiEdit NotebookEdit Read Glob Grep LS Agent Task TaskOutput TaskStop TaskCreate TaskUpdate TaskList TaskGet TodoWrite AskUserQuestion EnterPlanMode ExitPlanMode Skill WebSearch WebFetch ToolSearch SendMessage SendUserFile Artifact StructuredOutput SubagentHandback'.split(
    ' ',
  ),
)
function classify(name, input) {
  if (name === 'Bash' || name === 'PowerShell') {
    const cmd = clean(input.command, 512)
    if (/^(?:echo|printf|write-host|write-output)\s/i.test(cmd)) return name
    if (
      /\b(pytest|unittest|vitest|jest|rspec|invoke-pester|playwright test|go test|cargo test|dotnet test|deno test|node --test|(?:npm|yarn|pnpm|bun) (run )?test)\b/i.test(
        cmd,
      )
    )
      return 'Test'
    if (/\b(?:(?:npm|pnpm|yarn|bun)(?: run)?|dotnet|cargo|go|deno|vite|next) build\b/i.test(cmd))
      return 'Build'
    if (/\b(?:eslint|ruff check|prettier|cargo clippy|lint)\b/i.test(cmd)) return 'Lint'
    if (/^(?:git|gh)\s/.test(cmd)) return 'Git'
  }
  return tools.has(name) ? name : name?.startsWith?.('mcp__') ? 'Integration' : 'Tool'
}
export function newStream(id, agent = false) {
  return {
    id,
    agent,
    project: 'Local project',
    title: '',
    role: agent ? 'Subagent' : 'Claude',
    model: '',
    events: [],
    pending: new Map(),
    partial: false,
  }
}
const status = (s) => (['completed', 'in_progress', 'pending', 'deleted'].includes(s) ? s : 'pending')
function tasks(name, i) {
  if (name === 'TodoWrite' && Array.isArray(i.todos))
    return {
      reset: true,
      tasks: i.todos.slice(0, 40).map((task, k) => ({
        id: 'todo' + k,
        subject: clean(task?.content),
        status: status(task?.status),
      })),
    }
  if (name === 'TaskCreate') return { tasks: [{ subject: clean(i.subject), status: 'pending' }] }
  if (name === 'TaskUpdate')
    return {
      tasks: [
        {
          id: clean(String(i.taskId), 32),
          subject: clean(i.subject),
          status: i.status ? status(i.status) : undefined,
        },
      ],
    }
  return {}
}
function fileInfo(value, cwd) {
  const file = base(value)
  if (!file) return {}
  const style = typeof cwd === 'string' && cwd.includes('\\') ? path.win32 : path.posix
  let location = style.normalize(
    style.isAbsolute(value) ? value : style.join(typeof cwd === 'string' ? cwd : '', value),
  )
  if (style === path.win32) location = location.toLowerCase()
  return { file, fileId: createHash('sha256').update(location).digest('hex').slice(0, 12) }
}
function countLines(patches) {
  if (!Array.isArray(patches)) return {}
  let plus = 0,
    minus = 0
  for (const patch of patches) {
    if (!Array.isArray(patch?.lines)) continue
    for (const line of patch.lines) {
      if (line?.[0] === '+') plus++
      if (line?.[0] === '-') minus++
    }
  }
  return plus || minus ? { plus, minus } : {}
}
function add(s, event) {
  if (s.events.length >= 240) {
    s.events.shift()
    s.partial = true
  }
  s.events.push(event)
}
export function accept(s, r) {
  if (!r || typeof r !== 'object') return
  if (r.type === 'ai-title' || r.type === 'custom-title') {
    if (r.customTitle) s.custom = true
    if (!s.custom || r.customTitle) s.title = clean(r.customTitle || r.aiTitle)
    return
  }
  const t = Date.parse(r.timestamp)
  if (!Number.isFinite(t)) return
  const m = r.message
  if (r.type === 'system') {
    if (r.subtype === 'api_error') add(s, { t, kind: 'error', tool: 'API' })
    if (r.subtype === 'turn_duration' && s.events.at(-1)?.kind !== 'done') add(s, { t, kind: 'done' })
    return
  }
  if (!m || !['user', 'assistant'].includes(r.type)) return
  if (r.cwd) s.project = base(r.cwd) || 'Local project'
  if (m.model?.startsWith?.('claude-')) s.model = clean(m.model, 48)
  const parts = Array.isArray(m.content) ? m.content : [{ type: 'text' }]
  if (r.type === 'user') {
    const results = parts.filter((b) => b?.type === 'tool_result')
    if (!results.length && !r.isMeta && !r.isCompactSummary && !r.toolUseResult)
      add(s, { t, kind: 'request' })
    for (const b of results) {
      const prev = s.pending.get(b.tool_use_id)
      s.pending.delete(b.tool_use_id)
      const result = r.toolUseResult
      const tool =
        prev?.tool ||
        (result?.filePath && result?.structuredPatch ? (result.type ? 'Write' : 'Edit') : 'Tool')
      if (tool === 'SubagentHandback' && !b.is_error) continue
      const kind =
        b.is_error ||
        result?.interrupted ||
        (Number.isFinite(Number(result?.exitCode)) && Number(result.exitCode) !== 0)
          ? 'error'
          : result?.backgroundTaskId
            ? 'background'
            : 'ok'
      const e = { t, kind, tool }
      if (prev?.file) {
        e.file = prev.file
        e.fileId = prev.fileId
      } else Object.assign(e, fileInfo(result?.filePath, r.cwd))
      if (kind === 'ok' && ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool))
        Object.assign(e, countLines(result?.structuredPatch))
      if (prev) e.duration = Math.max(0, t - prev.t)
      if (kind === 'ok' && prev?.tasks) {
        e.tasks = prev.tasks
        if (prev.reset) e.reset = true
        if (tool === 'TaskCreate')
          e.tasks[0].id = clean(String(result?.task?.id || result?.taskId || t), 32)
      }
      add(s, e)
      if (kind === 'ok' && r.toolEndsTurn === true) add(s, { t, kind: 'done' })
    }
    return
  }
  const calls = parts.filter((b) => b?.type === 'tool_use' || b?.type === 'server_tool_use')
  if (calls.length) {
    for (const b of calls) {
      const input = b.input || {},
        tool = classify(b.name, input)
      const e = {
        t,
        kind:
          tool === 'SubagentHandback'
            ? 'done'
            : tool === 'AskUserQuestion' || tool === 'ExitPlanMode'
              ? 'question'
              : 'call',
        tool,
      }
      Object.assign(e, fileInfo(input.file_path || input.notebook_path || input.path, r.cwd))
      if (['Agent', 'Task'].includes(tool)) e.subject = clean(input.description)
      if (b.id) s.pending.set(b.id, { ...e, ...tasks(tool, input) })
      if (s.pending.size > 192) s.pending.delete(s.pending.keys().next().value)
      add(s, e)
    }
  } else if (r.isApiErrorMessage) add(s, { t, kind: 'error', tool: 'API' })
  else if (parts.some((b) => b?.type === 'text'))
    add(s, {
      t,
      kind: m.stop_reason === 'end_turn' || m.stop_reason === 'stop_sequence' ? 'done' : 'talk',
    })
  else if (parts.some((b) => b?.type === 'thinking' || b?.type === 'redacted_thinking'))
    add(s, { t, kind: 'think' })
}
export function snapshot(s) {
  const { id, agent, project, title, role, model, events, partial } = s
  return {
    id,
    agent,
    project,
    title,
    role,
    model,
    partial,
    events: events.slice().sort((a, b) => a.t - b.t),
  }
}
export function describeAgent(s, meta) {
  s.role = clean(meta?.agentType, 40) || 'Subagent'
  s.title = clean(meta?.description)
}
