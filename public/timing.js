// A zero cap means one render per browser refresh. Direct desktop motion
// should never be rounded down to a divisor of the monitor's refresh rate.
export function frameLimit({ handheld, active, idle, reduced, quality }) {
  if (active && !handheld) return 0
  if (idle) return 10
  if (reduced) return 12
  if (quality === 'eco') return 20
  if (quality === 'sharp' || active) return 60
  return 30
}

// For background animation, advance the deadline instead of measuring from
// the last rendered frame. Keep fractional time across uneven refresh rates,
// but never queue up missed frames after a long task or a suspended tab.
export function frameClock() {
  let next = 0,
    rate
  return (stamp, fps) => {
    if (fps !== rate) {
      next = stamp
      rate = fps
    }
    if (!rate) return true
    if (stamp + 0.6 < next) return false
    const interval = 1000 / rate
    next += interval * (1 + Math.floor(Math.max(0, stamp - next) / interval))
    return true
  }
}
