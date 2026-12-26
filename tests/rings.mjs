import assert from 'node:assert/strict'
import { startFilm, saveFilm } from './canvas-film.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { launch, freeze, resume } from './harness.mjs'
import { scenarios } from './scenarios.ts'
import { moveIndices } from './endgame.mjs'

const dir = 'evidence/rings/'
await mkdir(dir, { recursive: true })
const { page: p, close } = await launch()
const shot = (name) => p.screenshot({ path: dir + name + '.png' })
const square = (s) => moveIndices(s)[0]
const click = async (name) =>
  p.mouse.click(...(await p.evaluate((i) => arenaTest.view.project(i), square(name))))
const settled = (phase = 'READY') =>
  p.waitForFunction((phase) => {
    const { view, game } = arenaTest
    return game.phase === phase && view.director.revision === game.revision
  }, phase)
async function setup(pos) {
  await p.evaluate((pos) => arenaTest.game.reset(pos), pos)
  await settled()
}
async function focus(name) {
  await p.evaluate((i) => {
    const { game, view } = arenaTest
    const c = view.camera
    c.target.copyFrom(view.director.actors.get(game.position.board[i].id).plinth.position)
    c.beta = 0.49
    c.target.y = 0.34
    c.radius = 3.8
    c.fov = 0.48
    c.targetScreenOffset.set(0, 0)
  }, square(name))
  await p.waitForTimeout(100)
}
const home = async () => {
  await p.evaluate(() => {
    const v = arenaTest.view
    v.camera.target.setAll(0)
    v.camera.radius = 17
    v.home()
  })
  await p.waitForTimeout(120)
}

// The recording uses uninterrupted game time. Close shots change only the
// inspection camera, and clicks go through the normal picking plane.
async function record() {
  await startFilm(p)
  for (const name of ['C3', 'B6']) {
    await p.waitForTimeout(1550)
    await focus(name)
    await p.waitForTimeout(2100)
    await click(name)
    await settled('SELECTED')
    await p.mouse.move(8, 8)
    await p.waitForTimeout(2870)
    await home()
    await p.waitForTimeout(520)
    await click(name === 'C3' ? 'D4' : 'C5')
    await settled()
    await p.mouse.move(8, 8)
  }
  await p.waitForTimeout(850)
  await saveFilm(p, 'rings', dir + 'rings.mp4')
}

// Isolate the top of a real plinth for precise angle measurements. The
// separate localization test checks all 24 with the warriors visible.
async function measure(name, selected) {
  await focus(name)
  const result = await p.evaluate((i) => {
    const { view, game } = arenaTest
    const { scene, director, camera } = view
    const actor = director.actors.get(game.position.board[i].id)
    const origin = actor.plinth.position
    const gl = document.querySelector('canvas').getContext('webgl2')
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const pixels = new Uint8Array(w * h * 4)
    const viewport = camera.viewport.toGlobal(w, h)
    const read = (ms) => {
      view.paint(game, ms)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const transform = scene.getTransformMatrix()
      return [0.36, 0.291, 0.459].map((r) =>
        Array.from({ length: 720 }, (_, j) => {
          const angle = (j * Math.PI) / 360
          const pt = new origin.constructor(
            origin.x + r * Math.cos(angle),
            0.076,
            origin.z + r * Math.sin(angle),
          )
          const v = origin.constructor.Project(
            pt,
            transform.constructor.IdentityReadOnly,
            transform,
            viewport,
          )
          const at = 4 * ((h - 1 - Math.floor(v.y)) * w + Math.floor(v.x))
          return pixels[at] + pixels[at + 1] + pixels[at + 2]
        }),
      )
    }
    actor.body.setEnabled(false)
    const first = read(0),
      next = read(500),
      five = read(4500),
      eight = read(3000)
    actor.body.setEnabled(true)
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
    return first.map((arc, track) => {
      const error = (other, shift = 0) =>
        mean(arc.map((v, j) => Math.abs(v - other[track][(720 + j + shift) % 720])))
      let best = 0
      for (let delta = -90; delta <= 90; delta++)
        if (error(next, delta) < error(next, best)) best = delta
      return {
        degreesInHalfSecond: best / 2,
        brightness: Math.round(mean(arc)),
        fixedError: Math.round(error(next)),
        returnError: Math.round(error(track === 0 ? five : eight)),
      }
    })
  }, square(name))
  await home()
  console.log(name, selected, result)
  const [outer, inner, sight] = result
  assert(Math.abs(outer.degreesInHalfSecond + 36) <= 0.5 && outer.returnError < 4)
  assert(Math.abs(inner.degreesInHalfSecond - 22.5) <= 0.5 && inner.returnError < 4)
  if (selected) assert(sight.degreesInHalfSecond === 0 && sight.fixedError < 3)
  return { outer, inner, sight }
}

async function inspect(name) {
  const normal = await measure(name, false)
  await click(name)
  await settled('SELECTED')
  await p.mouse.move(8, 8)
  if (name === 'C3') await shot('selected')
  await focus(name)
  await shot(name === 'C3' ? 'detail' : 'close-amber')
  await home()
  const chosen = await measure(name, true)
  for (const track of ['outer', 'inner', 'sight'])
    assert(chosen[track].brightness > normal[track].brightness + 12)
  return { normal, chosen }
}
async function verify() {
  const report = {}
  await shot('opening')
  report.cyan = await inspect('C3')
  await click('D4')
  await settled()
  await shot('amber')
  report.amber = await inspect('B6')
  await p.keyboard.press('Escape')
  await p.click('#rotate')
  await p.mouse.move(728, 450)
  await p.mouse.down()
  await p.mouse.move(841, 482, { steps: 7 })
  await p.mouse.up()
  await p.mouse.wheel(0, 250)
  await p.waitForFunction(() => arenaTest.view.rotated && arenaTest.view.zoom > 1)
  await click('B6')
  await settled('SELECTED')
  await shot('rotated')
  await p.click('#reset')
  await setup(scenarios['amber-chain']())
  await p.evaluate(() => {
    const { view, game } = arenaTest
    const d = view.director
    const checks = (window.checks = { phases: {}, errors: [], combat: 0, clockResumed: false })
    let last = d.ringSeconds
    view.scene.onAfterRenderObservable.add(() => {
      checks.phases[game.phase] = (checks.phases[game.phase] ?? 0) + 1
      if (view.scene.activeCamera.name === 'combat') checks.combat++
      if (game.locked && d.ringSeconds !== last) checks.errors.push('Clock moved during ' + game.phase)
      if (game.phase === 'CHAIN_CAPTURE' && d.ringSeconds !== last) checks.clockResumed = true
      last = d.ringSeconds
      if (checks.errors.length) return
      for (const actor of d.actors.values()) {
        const base = actor.plinth
        if (!base.isEnabled()) continue
        const i = actor.body.metadata.square
        const expected = !game.canPlay(i)
          ? d.idleBase
          : i === game.selected
            ? d.selectedBase
            : d.playableBase
        if (base.material !== expected) checks.errors.push([game.phase, i])
        // The fallen defender tumbles off its collapsing base.
        if (
          i !== game.action?.victim &&
          (base.position.y !== 0 ||
            base.position.x !== actor.body.position.x ||
            base.position.z !== actor.body.position.z)
        )
          checks.errors.push(['alignment', game.phase, i])
      }
    })
  })
  await click('C5')
  await click('E3')
  await freeze(p, 'CAPTURE_ANIMATION', 0.54)
  await shot('combat')
  await resume(p)
  await settled('CHAIN_CAPTURE')
  await p.waitForTimeout(360)
  const active = () =>
    p.evaluate(() =>
      [...arenaTest.view.director.actors.values()]
        .filter((w) => w.plinth.isEnabled() && w.plinth.material.name !== 'idle base')
        .map((w) => w.body.metadata.square)
        .sort((a, b) => a - b),
    )
  assert.deepEqual(await active(), [square('E3')])
  await shot('continuation')
  await click('G5')
  await settled()
  await setup(scenarios['return-row']())
  await click('B6')
  for (const to of ['D8', 'F6']) {
    await click(to)
    await settled('CHAIN_CAPTURE')
    assert.deepEqual(await active(), [square(to)])
    assert.equal(
      await p.evaluate(() => arenaTest.game.position.board[arenaTest.game.selected].king),
      false,
    )
  }
  await click('H8')
  const promotion = await freeze(p, 'PROMOTION_ANIMATION', 0.75)
  assert(promotion.crown && promotion.locked)
  await shot('promotion')
  await resume(p)
  await settled()
  assert(await p.evaluate((i) => arenaTest.game.position.board[i].king, square('H8')))
  await setup(scenarios['amber-chain']())
  await click('C5')
  await click('B4')
  await settled()
  await p.click('#restart')
  await p.click('#confirm')
  await settled()
  assert.deepEqual(await active(), ['A3', 'C3', 'E3', 'G3'].map(square))
  report.checks = await p.evaluate(() => window.checks)
  assert.deepEqual(report.checks.errors, [])
  assert(report.checks.combat > 0 && report.checks.clockResumed)
  for (const phase of [
    'MOVE_ANIMATION',
    'BURN_ANIMATION',
    'CAPTURE_ANIMATION',
    'TURN_RESOLUTION',
    'PROMOTION_ANIMATION',
  ])
    assert(report.checks.phases[phase] > 0, phase)
  await writeFile(dir + 'verification.json', JSON.stringify(report, null, 2) + '\n')
  console.log('PASS', report.checks)
}

try {
  await settled()
  if (process.argv.includes('--record')) await record()
  else await verify()
} finally {
  await close()
}
