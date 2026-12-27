import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { newStream, accept, snapshot, describeAgent } from './events.js'

const MB = 1024 * 1024
const streamKey = (f) => createHash('sha256').update(f).digest('hex').slice(0, 16)
const timeOf = (s) => s.events.at(-1)?.t || 0
const recent = (a, b) => b.stat.mtimeMs - a.stat.mtimeMs

// Do not recurse into tool results, project files, symlinks or external mounts.
function discover(root) {
  const parents = [],
    children = []
  function visit(dir, depth, parent) {
    let items
    try {
      items = fs.readdirSync(dir, { withFileTypes: true })
    } catch (e) {
      if (!depth) throw e
      return
    }
    for (const item of items) {
      const f = path.join(dir, item.name)
      if (item.isSymbolicLink()) continue
      if (
        item.isDirectory() &&
        depth < 7 &&
        (depth < 2 ||
          item.name === 'subagents' ||
          ['subagents', 'workflows'].includes(path.basename(dir)))
      ) {
        visit(f, depth + 1, depth === 1 ? f + '.jsonl' : parent)
      }
      if (!item.isFile() || !item.name.endsWith('.jsonl') || item.name.startsWith('agent-acompact-'))
        continue
      if (depth !== 1 && (!parent || !item.name.startsWith('agent-'))) continue
      try {
        const stat = fs.statSync(f)
        if (stat.size) (parent ? children : parents).push({ f, parent, stat })
      } catch {}
    }
  }
  visit(root, 0, null)
  return { parents: parents.sort(recent), children: children.sort(recent) }
}

export class Library {
  constructor(root) {
    this.root = root
    this.cache = new Map()
    this.alerts = new Map()
    this.revision = 0
    this.payload = { ready: false, sessions: [] }
  }
  read({ f, stat, parent }) {
    let entry = this.cache.get(f)
    if (entry && stat.size === entry.observed && stat.mtimeMs === entry.mtime && stat.ino === entry.ino)
      return entry.stream
    if (!entry || stat.size <= entry.observed || stat.ino !== entry.ino) {
      entry = { stream: newStream(streamKey(f), !!parent), size: 0, skip: false }
    }
    const s = entry.stream
    const start = Math.max(entry.size, stat.size - (parent ? 4 : 8) * MB)
    if (start > entry.size) {
      s.partial = true
      entry.skip = true
    }
    const fd = fs.openSync(f, 'r')
    try {
      const buf = Buffer.allocUnsafe(stat.size - start)
      let n = 0
      while (n < buf.length) {
        const got = fs.readSync(fd, buf, n, buf.length - n, start + n)
        if (!got) break
        n += got
      }
      const data = buf.subarray(0, n)
      let pos = 0,
        end
      while ((end = data.indexOf(10, pos)) >= 0) {
        if (entry.skip) entry.skip = false
        else if (end - pos > 3 * MB) s.partial = true
        else if (end > pos) {
          try {
            const head = data.toString('utf8', pos, Math.min(end, pos + 100))
            if (
              !/^\{\s*"type"\s*:\s*"(?:api-request-blob|data-flow-records|attachment|file-history-snapshot|last-prompt|call-started)"/.test(
                head,
              )
            )
              accept(s, JSON.parse(data.toString('utf8', pos, end)))
          } catch {
            s.partial = true
          }
        }
        pos = end + 1
      }
      // A writer may flush a complete object before it writes its trailing newline.
      if (!entry.skip && n > pos && n - pos <= 3 * MB) {
        try {
          accept(s, JSON.parse(data.toString('utf8', pos)))
          pos = n
        } catch {}
      }
      if (n - pos > 3 * MB) {
        entry.skip = true
        pos = n
        s.partial = true
      }
      entry.observed = start + n
      entry.size = start + pos
      entry.mtime = stat.mtimeMs
      entry.ino = stat.ino
    } finally {
      fs.closeSync(fd)
    }
    if (parent)
      try {
        const meta = f.replace(/\.jsonl$/, '.meta.json')
        const st = fs.lstatSync(meta)
        if (st.isFile() && st.size < 128 * 1024)
          describeAgent(s, JSON.parse(fs.readFileSync(meta, 'utf8')))
      } catch {}
    this.cache.set(f, entry)
    return s
  }
  notify(id, kind, now = Date.now()) {
    if (!['permission', 'question', 'idle'].includes(kind) || !/^[\w-]{1,150}$/.test(id)) return
    this.alerts.set(id, { t: now, kind })
    if (this.alerts.size > 64) this.alerts.delete(this.alerts.keys().next().value)
    this.dirty = true
  }
  scan(now = Date.now()) {
    let index
    try {
      index = discover(this.root)
    } catch (e) {
      if (this.payload.ready !== true || !this.payload.issue) {
        this.payload = {
          ready: true,
          issue: e.code === 'ENOENT' ? 'missing' : 'unreadable',
          sessions: [],
        }
        this.revision++
      }
      return this.payload
    }
    const { parents, children } = index
    const selected = new Set(parents.slice(0, 20).map((x) => x.f))
    for (const p of parents) if (now - p.stat.mtimeMs < 600000) selected.add(p.f)
    for (const child of children) if (now - child.stat.mtimeMs < 600000) selected.add(child.parent)
    const list = parents.filter((x) => selected.has(x.f))
    const agentLimit = list.length + 56
    const agents = children.filter((x) => selected.has(x.parent))
    // Reserve space for the most recent teammate of each session, then fill by activity.
    const reserved = new Set()
    for (const a of agents) {
      if (list.length < agentLimit || !reserved.has(a.parent) || now - a.stat.mtimeMs < 600000)
        list.push(a)
      reserved.add(a.parent)
    }
    const active = new Set(list.map((x) => x.f))
    for (const key of this.cache.keys())
      if (!active.has(key)) {
        this.cache.delete(key)
        this.dirty = true
      }
    if (
      this.payload.ready &&
      !this.payload.issue &&
      !this.dirty &&
      list.every(({ f, stat }) => {
        const e = this.cache.get(f)
        return e && e.mtime === stat.mtimeMs && e.observed === stat.size && e.ino === stat.ino
      })
    )
      return this.payload

    let unreadable = 0
    const sessions = new Map()
    for (const entry of list) {
      const { f, parent } = entry
      try {
        const view = snapshot(this.read(entry))
        if (!parent) {
          const id = path.basename(f, '.jsonl'),
            alert = this.alerts.get(id)
          if (alert && alert.t > timeOf(view)) view.events.push(alert)
          sessions.set(f, {
            id: view.id,
            project: view.project,
            title: view.title,
            workers: [view],
            last: timeOf(view),
          })
        } else if (view.events.length) {
          const session = sessions.get(parent)
          if (session) {
            session.workers.push(view)
            session.last = Math.max(session.last, timeOf(view))
          }
        }
      } catch {
        unreadable++
      }
    }
    const result = [...sessions.values()].filter((s) => s.last > 0).sort((a, b) => b.last - a.last)
    for (const s of result) {
      const [main, ...rest] = s.workers
      s.workers = [main, ...rest.sort((a, b) => timeOf(b) - timeOf(a))]
    }
    this.payload = { ready: true, sessions: result, unreadable }
    this.dirty = false
    this.revision++
    return this.payload
  }
}
