// Optional Claude Code Notification hook. Never return instructions, text or decisions.
const http = require('node:http')
let input = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (data) => {
  if (input.length < 65536) input += data
})
process.stdin.on('end', () => {
  try {
    const event = JSON.parse(input)
    if (event.hook_event_name !== 'Notification') return
    const kind = {
      permission_prompt: 'permission',
      agent_needs_input: 'question',
      elicitation_dialog: 'question',
      elicitation_url_dialog: 'question',
      idle_prompt: 'idle',
    }[event.notification_type]
    const id = event.session_id
    if (!kind || typeof id !== 'string' || !/^[\w-]{1,150}$/.test(id)) return
    const request = http.request({
      host: '127.0.0.1',
      port: 47831,
      path: '/signal',
      method: 'POST',
      headers: { 'X-Sidecar': 'notification' },
      timeout: 500,
    })
    request
      .on('error', () => {})
      .on('timeout', () => request.destroy())
      .on('response', (response) => response.resume())
    request.end(JSON.stringify({ id, kind }))
  } catch {}
})
