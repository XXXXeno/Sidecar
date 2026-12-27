// Print an optional, machine-specific Notification hook without editing settings.
// Claude Code command hooks normally use Bash, including Git Bash on Windows.
import { fileURLToPath } from 'node:url'
const executable = process.execPath.replaceAll('\\', '/')
const adapter = fileURLToPath(new URL('./notify.cjs', import.meta.url)).replaceAll('\\', '/')
const quote = (str) => "'" + str.replaceAll("'", "'\"'\"'") + "'"
const command = quote(executable) + ' ' + quote(adapter)
const rule = {
  matcher: 'permission_prompt|agent_needs_input|elicitation_dialog|elicitation_url_dialog|idle_prompt',
  hooks: [{ type: 'command', command, timeout: 3 }],
}
console.log(JSON.stringify({ hooks: { Notification: [rule] } }, null, 2))
