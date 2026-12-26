import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IdleClock, IdleMotion, gestures } from '../src/view/idle.ts'

test('24 idle rigs share three gesture slots, avoid unison and respect cooldowns', () => {
  const clock = new IdleClock()
  const actors = Array.from({ length: 24 }, () => {
    const idle = new IdleMotion()
    idle.reset()
    return { idle, previous: -1, ready: 0 }
  })
  for (let frame = 1; frame <= 3600; frame++) {
    clock.time = frame / 30
    let used = 0,
      count = 0
    for (const actor of actors) {
      const { idle } = actor
      const before = idle.action
      idle.update(clock, false, false, true, false, false)
      if (before !== idle.action) {
        if (before !== -1) actor.ready = clock.time + 8
        if (idle.action !== -1) {
          assert(clock.time >= actor.ready)
          assert.notEqual(idle.action, actor.previous)
          actor.previous = idle.action
        }
      }
      if (idle.action < 0) continue
      const bit = 1 << idle.action
      assert.equal(used & bit, 0)
      used |= bit
      count++
    }
    assert(count <= 3)
    assert.equal(clock.count, count)
    assert.equal(clock.occupied, used)
  }
})

test('selection blends out a gesture and movement takes priority on the next frame', () => {
  const clock = new IdleClock()
  const idle = new IdleMotion()
  idle.reset()
  clock.time = 21
  idle.update(clock, false, false, true, false, true)
  const action = idle.action
  assert(action >= 0)
  clock.time += gestures[action].duration / 2
  idle.update(clock, true, false, true, false, true)
  assert.equal(idle.action, action)
  for (let i = 0; i < 4; i++) {
    clock.time += 0.06
    idle.update(clock, true, true, false, false, false)
  }
  assert.equal(idle.action, -1)
  assert.equal(clock.count, 0)
  assert.equal(idle.reach + idle.release, 0)
  assert(!idle.breath && !idle.lift)
})

test('reduced motion clears the active gesture and keeps the stance still', () => {
  const clock = new IdleClock()
  const idle = new IdleMotion()
  idle.reset()
  clock.time = 21
  idle.update(clock, false, false, true, false, true)
  assert.equal(clock.count, 1)
  idle.update(clock, false, false, true, true, true)
  assert.equal(clock.count, 0)
  assert.equal(clock.occupied, 0)
  clock.time += 30
  assert.equal(idle.update(clock, false, false, true, true, false), false)
  assert(!idle.shift && !idle.breath && !idle.yaw)
})
