import test from 'node:test'
import assert from 'node:assert/strict'
import { frameClock, frameLimit } from '../public/timing.js'

const refreshRates = [60, 75, 90, 120, 144, 165, 240]

test('desktop camera input uses every available refresh, including at 75 Hz', () => {
  for (const quality of ['eco', 'balanced', 'sharp']) {
    const fps = frameLimit({ handheld: false, active: true, quality })
    assert.equal(fps, 0)
    for (const hz of refreshRates) {
      const due = frameClock()
      for (let i = 0; i < 2 * hz; i++) {
        assert.ok(due((1000 * i) / hz, fps), `lost refresh ${i} at ${hz} Hz`)
      }
    }
  }
})

test('background animation maintains its average rate between uneven refresh intervals', () => {
  for (const hz of refreshRates) {
    for (const fps of [10, 12, 20, 30, 60]) {
      const due = frameClock()
      let drawn = 0
      for (let i = 0; i < 5 * hz; i++) {
        if (due((1000 * i) / hz, fps)) drawn++
      }
      assert.equal(drawn, 5 * fps, `${fps} fps at ${hz} Hz`)
    }
  }
})

test('starting input wakes on the next refresh and stopping restores the passive limit', () => {
  const due = frameClock()
  assert.ok(due(0, 10))
  assert.ok(!due(13.33, 10))
  assert.ok(due(26.67, 0))
  assert.ok(due(40, 0))
  assert.ok(due(53.33, 30))
  assert.ok(!due(66.67, 30))
  assert.ok(!due(80, 30))
  assert.ok(due(93.33, 30))
})

test('a suspended tab resumes without a burst of catch-up frames', () => {
  const due = frameClock()
  assert.ok(due(0, 20))
  assert.ok(due(60003, 20))
  assert.ok(!due(60016, 20))
  assert.ok(!due(60030, 20))
  assert.ok(due(60051, 20))
})

test('idle, motion and graphics settings still limit background and phone animation', () => {
  assert.equal(frameLimit({ idle: true, quality: 'sharp' }), 10)
  assert.equal(frameLimit({ reduced: true, quality: 'sharp' }), 12)
  assert.equal(frameLimit({ quality: 'eco' }), 20)
  assert.equal(frameLimit({ quality: 'balanced' }), 30)
  assert.equal(frameLimit({ quality: 'sharp' }), 60)
  assert.equal(frameLimit({ handheld: true, active: true, quality: 'eco' }), 20)
  assert.equal(frameLimit({ handheld: true, active: true, reduced: true }), 12)
  assert.equal(frameLimit({ handheld: true, active: true, quality: 'balanced' }), 60)
  assert.equal(frameLimit({ handheld: false, active: true, reduced: true }), 0)
})
