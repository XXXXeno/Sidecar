import test from 'node:test'
import assert from 'node:assert/strict'
import { screenTimer } from '../public/display.js'

function setup(request) {
  const locks = [],
    updates = []
  let now = 1_800_000_000_000
  const page = new EventTarget()
  const api = {
    async request(kind) {
      assert.equal(kind, 'screen')
      const lock = new EventTarget()
      lock.released = false
      lock.release = async () => {
        lock.released = true
        lock.dispatchEvent(new Event('release'))
      }
      locks.push(lock)
      if (request) await request()
      return lock
    },
  }
  const timer = screenTimer(
    api,
    page,
    (s) => updates.push(s),
    () => now,
  )
  return {
    locks,
    updates,
    timer,
    advance(ms) {
      now += ms
    },
    async hide(hidden = true) {
      page.hidden = hidden
      page.dispatchEvent(new Event('visibilitychange'))
      await Promise.resolve()
    },
  }
}

test('display time starts off, pauses while hidden and never extends beyond the original end', async (t) => {
  const { timer, locks, hide, advance } = setup()
  t.after(() => timer.set(0))
  assert.equal(screenTimer(null), null)
  assert.equal(timer.state().minutes, 0)
  assert.equal(locks.length, 0)
  await timer.set(30)
  assert.equal(timer.state().active, true)
  const until = timer.state().until
  await hide()
  assert.equal(locks[0].released, true)
  assert.equal(timer.state().active, false)
  advance(30000)
  await hide(false)
  assert.equal(timer.state().until, until)
  assert.equal(timer.state().active, true)
  await hide()
  advance(1800001)
  await hide(false)
  assert.equal(timer.state().minutes, 0)
  assert.equal(locks.length, 2)
})

test('an off switch or a system release ends the request without a retry loop', async (t) => {
  const { timer, locks, hide } = setup()
  t.after(() => timer.set(0))
  await timer.set('60')
  await timer.set(120)
  assert.equal(locks.length, 1)
  await locks[0].release()
  assert.equal(timer.state().active, false)
  assert.equal(timer.state().minutes, 0)
  await hide()
  await hide(false)
  assert.equal(locks.length, 1)
  await timer.set(240)
  await timer.set(0)
  assert.ok(locks[1].released)
  assert.equal(timer.state().minutes, 0)
  await timer.set(999)
  assert.equal(locks.length, 2)
})

test('a late grant is released after cancellation and denied requests leave the screen free', async (t) => {
  let resolve
  const pending = new Promise((r) => {
    resolve = r
  })
  const { timer, locks } = setup(() => pending)
  t.after(() => timer.set(0))
  const task = timer.set(60)
  await timer.set(0)
  resolve()
  await task
  assert.equal(locks[0].released, true)
  assert.equal(timer.state().active, false)
  const denied = setup(() => Promise.reject(new Error('blocked'))).timer
  t.after(() => denied.set(0))
  await denied.set('30')
  assert.match(denied.state().message, /power settings/)
  assert.equal(denied.state().minutes, 0)
})
