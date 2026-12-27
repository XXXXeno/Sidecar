// A screen request belongs to this window. Never persist it alongside ordinary display choices.
export const screenTimes = { 0: 'Off', 30: '30 minutes', 60: '1 hour', 120: '2 hours', 240: '4 hours' }

export function screenTimer(api, page, update, now = Date.now) {
  if (typeof api?.request !== 'function') return null
  let until = 0,
    minutes = 0,
    lock,
    timer,
    attempt = 0,
    message = ''
  const state = () => ({
    minutes,
    until,
    active: !!lock,
    message: message || 'This window only. Keeping the screen on can delay automatic locking.',
  })
  function publish(note = '') {
    message = note
    update(state())
  }
  function release(item) {
    if (item && !item.released) item.release().catch(() => {})
  }
  function stop(note = '') {
    ++attempt
    clearTimeout(timer)
    until = minutes = 0
    const old = lock
    lock = null
    release(old)
    publish(note)
  }
  async function refresh() {
    const left = until - now()
    if (left <= 0) return stop()
    const version = ++attempt
    clearTimeout(timer)
    timer = setTimeout(refresh, left)
    if (page.hidden) {
      const old = lock
      lock = null
      release(old)
      return publish('Paused while this window is hidden.')
    }
    const end = new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    const status =
      'Screen awake until ' + end + ' while this window is visible. Auto-lock may be delayed.'
    if (lock && !lock.released) return publish(status)
    publish('Requesting screen time…')
    const denied = 'Screen sleep is allowed. Your browser or power settings may prevent this option.'
    try {
      const next = await api.request('screen')
      // A change of tab, timer or window can race an in-flight request.
      if (version !== attempt) return release(next)
      if (now() >= until || page.hidden) {
        release(next)
        return refresh()
      }
      if (next.released) return stop(denied)
      lock = next
      next.addEventListener(
        'release',
        () => {
          if (next !== lock) return
          lock = null
          if (page.hidden) publish('Paused while this window is hidden.')
          else stop('Your device released the screen. Choose a duration to try again.')
        },
        { once: true },
      )
      publish(status)
    } catch {
      if (version === attempt && !page.hidden) stop(denied)
    }
  }
  page.addEventListener('visibilitychange', () => {
    if (until) refresh()
  })
  return {
    state,
    set(value) {
      const n = Number(value)
      if (!n || !Object.hasOwn(screenTimes, n)) return stop()
      minutes = n
      until = now() + minutes * 60000
      return refresh()
    },
  }
}
