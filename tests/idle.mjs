import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { launch, freeze, resume, useHammers } from './harness.mjs'
import { gestures } from '../src/view/idle.ts'
import { scenarios } from './scenarios.ts'

const dir = 'evidence/idle/'
await mkdir(dir, { recursive: true })
const { page: p, close } = await launch()
const ready = async (phase = 'READY') =>
  p.waitForFunction(
    (phase) =>
      arenaTest.game.phase === phase && arenaTest.game.revision === arenaTest.view.director.revision,
    phase,
  )
const click = async (i) => p.mouse.click(...(await p.evaluate((i) => arenaTest.view.project(i), i)))
try {
  await useHammers(p)
  // Sweep every clip, checking actual skinned vertices in weapon space
  // and in board space. Isolate this pass from the live match.
  const sweep = await p.evaluate(
    (durations) => {
      const { view, ui } = arenaTest
      Object.defineProperty(ui, 'paused', { configurable: true, value: true })
      const results = []
      for (const id of [42, 17]) {
        const actor = view.director.actors.get(id)
        const { body, idle } = actor
        const { bones } = body.skeleton
        const hammer = bones[4]
        const ids = body.getVerticesData('matricesIndices')
        const pos = body.position.clone(),
          pt = pos.clone()
        const cos = Math.cos(body.rotation.y),
          sin = Math.sin(body.rotation.y)
        for (const king of [false, true]) {
          actor.setKing(king)
          const r = {
            king,
            side: actor.side,
            samples: 0,
            extent: 0,
            head: 1,
            shaft: 1,
            grip: 0,
            boots: 0,
            maxStretch: 0,
            step: 0,
          }
          const clock = { time: 0 }
          const prev = pos.clone()
          const sample = (first, resting) => {
            body.skeleton.prepare(true)
            body.skeleton.computeAbsoluteMatrices(true)
            r.samples++
            for (const j of [2, 3, 7, 8]) r.maxStretch = Math.max(r.maxStretch, bones[j].getScale().y)
            for (const j of [9, 10]) {
              const hand = bones[j].getAbsolutePosition()
              const local = hammer.getLocalPositionFromAbsolute(hand)
              if (j === 9 || (!idle.reach && !idle.release))
                r.grip = Math.max(r.grip, Math.hypot(local.x, local.z))
              if (j === 10 && resting) {
                if (!first) r.step = Math.max(r.step, hand.subtract(prev).length())
                prev.copyFrom(hand)
              }
            }
            const inv = hammer.getAbsoluteMatrix().clone().invert()
            function examine(data, crown) {
              for (let i = 0; i < data.length; i += 3) {
                const j = crown ? -1 : ids[(i / 3) * 4]
                pos.set(data[i], data[i + 1], data[i + 2])
                if (resting)
                  r.extent = Math.max(
                    r.extent,
                    Math.abs(cos * pos.x + sin * pos.z),
                    Math.abs(cos * pos.z - sin * pos.x),
                  )
                if (j === 4) continue
                pos.constructor.TransformCoordinatesToRef(pos, inv, pt)
                const { x, y, z } = pt
                r.head = Math.min(
                  r.head,
                  Math.max(Math.abs(x) - 0.119, Math.abs(y - 0.652) - 0.11, Math.abs(z) - 0.196),
                )
                if (j !== 9 && j !== 10)
                  r.shaft = Math.min(
                    r.shaft,
                    Math.max(
                      Math.sqrt(x * x + z * z) - (y < -0.07 ? 0.037 : y > 0.46 ? 0.045 : 0.031),
                      -0.085 - y,
                      y - 0.55,
                    ),
                  )
              }
            }
            examine(body.getPositionData(true), false)
            if (king) examine(actor.crown.getPositionData(true), true)
          }
          for (const [index, duration] of durations.entries()) {
            idle.reset()
            idle.started = 0
            idle.action = index
            idle.strength = 1.04
            idle.phase = index * 0.9
            idle.drift = index * 1.42
            const foot = bones[14].position.clone()
            for (let k = 0; k < 64; k++) {
              clock.time = (k / 64) * duration
              idle.update(clock, false, false, false, false, true)
              actor.pose(0, -1, false, idle)
              sample(k === 0, true)
              if (k === 0) foot.copyFrom(bones[14].position)
              r.boots = Math.max(r.boots, bones[14].position.subtract(foot).length())
            }
          }
          for (const phase of ['walk', 'attack', 'floor']) {
            idle.reset()
            idle.started = -1.2
            idle.action = 1
            for (let j = 0; j <= 200; j++) {
              const t = j / 200
              clock.time = t * (phase === 'walk' ? 0.66 : 1.98)
              idle.update(clock, false, true, false, false, true)
              const progress =
                phase === 'walk' ? t : Math.min(t / 0.22, 1) + Math.max(0, (t - 0.8) / 0.2)
              actor.pose(
                Math.sin(progress * 2 * Math.PI),
                phase === 'walk' ? -1 : t,
                phase === 'floor',
                idle,
              )
              sample(j === 0, false)
            }
          }
          if (king) {
            idle.reset()
            idle.update(clock, false, false, false, true, true)
            for (let i = 0; i <= 100; i++) {
              actor.setKing(true, i / 100)
              actor.pose(0, -1, false, idle)
              sample(i === 0, true)
            }
          }
          results.push(r)
        }
      }
      return results
    },
    gestures.map((g) => g.duration),
  )
  console.table(sweep)
  for (const s of sweep) {
    assert(s.extent < 0.5 && s.head > 0 && s.shaft > 0)
    assert(s.boots === 0 && s.grip < 1e-5 && s.maxStretch < 1.15 && s.step < 0.052)
  }

  await p.reload()
  await p.click('#twoPlayers')
  await p.waitForFunction(() => window.arenaTest && document.querySelector('#loading').hidden)
  await ready()
  // Interrupt a glove at the temple with real input, then capture during
  // a free-hand gesture by the defender. Input must advance immediately.
  const cue = async (id, action) => {
    await p.evaluate(
      ([id, action]) => {
        const d = arenaTest.view.director,
          m = d.actors.get(id).idle
        m.action = action
        m.started = d.idleClock.time - 1.1
        d.idleClock.count++
        d.idleClock.occupied |= 1 << action
      },
      [id, action],
    )
    await p.waitForFunction((id) => {
      const m = arenaTest.view.director.actors.get(id).idle
      return m.reach > 0.9 || m.release > 0.9
    }, id)
  }
  await cue(42, 1)
  await click(42)
  assert.equal(await p.evaluate(() => arenaTest.game.phase), 'SELECTED')
  await click(35)
  const interrupt = await p.evaluate(() => [arenaTest.game.phase, arenaTest.game.progress])
  assert(interrupt[0] === 'MOVE_ANIMATION' && interrupt[1] < 0.3)
  await ready()
  await p.evaluate((pos) => arenaTest.game.reset(pos), scenarios['amber-chain']())
  await ready()
  await click(26)
  const defender = await p.evaluate(() => arenaTest.game.position.board[35].id)
  await cue(defender, 5)
  await click(44)
  const impact = await freeze(p, 'CAPTURE_ANIMATION', 0.6)
  assert(impact.sparks > 0 && impact.locked)
  assert.equal(
    await p.evaluate((id) => arenaTest.view.director.actors.get(id).idle.action, defender),
    -1,
  )
  await resume(p)
  await ready('CHAIN_CAPTURE')
  await click(30)
  await ready()
  await p.evaluate((pos) => arenaTest.game.reset(pos), scenarios['walk-crown']())
  await ready()
  await click(10)
  await click(3)
  const promotion = await freeze(p, 'PROMOTION_ANIMATION', 0.55)
  assert(promotion.crown && promotion.locked)
  await resume(p)
  await ready()
  await p.evaluate(() => {
    arenaTest.game.speed = 'reduced'
    arenaTest.game.reset()
  })
  await ready()
  assert(
    await p.evaluate(() =>
      [...arenaTest.view.director.actors.values()].every((a) => !a.idle.breath && a.idle.action === -1),
    ),
  )
  await writeFile(
    dir + 'poses.json',
    JSON.stringify({ sweep, interrupt, impact, promotion }, null, 2) + '\n',
  )
  console.log('PASS mouse interruption, capture, continuation, promotion and reduced motion')
} finally {
  await close()
}
