import { newSignals } from './insights.js'

export function permission() {
  return typeof Notification === 'function' &&
    window.isSecureContext &&
    typeof Notification.requestPermission === 'function'
    ? Notification.permission
    : 'unavailable'
}
export async function askAlerts() {
  if (permission() === 'granted') return true
  if (permission() !== 'default') return false
  try {
    return (await Notification.requestPermission()) === 'granted'
  } catch {
    return false
  }
}

// Keep names, paths and project details off the lock screen. Tag each notice
// consistently so two local displays don't leave two copies in the system tray.
export function desktopAlerts(onSelect) {
  let previous
  const displayed = new Map()
  const close = () => {
    for (const popup of displayed.values()) popup.close()
    displayed.clear()
  }
  function refresh(info, now, preference) {
    const signals = newSignals(previous, info, now)
    previous = info
    if (preference === 'off' || permission() !== 'granted') {
      close()
      return
    }
    const ids = new Set(info.tips.map((item) => item.workerId + '-' + item.t + '-' + item.kind))
    for (const [key, notice] of displayed)
      if (!ids.has(key)) {
        notice.close()
        displayed.delete(key)
      }
    for (const item of signals) {
      if (item.kind === 'done' && preference !== 'all') continue
      if (item.mode === 'error' && preference === 'prompts') continue
      const key = item.workerId + '-' + item.t + '-' + item.kind
      if (displayed.has(key)) continue
      const message =
        item.mode === 'input'
          ? 'Claude needs your input'
          : item.mode === 'error'
            ? 'A Claude Code tool failed'
            : 'Claude finished a reply'
      try {
        const notice = new Notification(message, {
          body: 'Open Sidecar to review the session.',
          tag: 'sidecar-' + key,
          icon: '/touch-icon.png',
        })
        notice.onclick = () => {
          window.focus()
          onSelect(item)
          notice.close()
        }
        notice.onclose = () => displayed.delete(key)
        displayed.set(key, notice)
      } catch {}
    }
  }
  return { refresh, close }
}
