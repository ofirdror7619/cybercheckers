import { launch, freeze, resume, useHammers } from './harness.mjs'
import { boardAt } from './scenarios.ts'
import { endgame, moveIndices } from './endgame.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const dir = 'evidence/arena/'
await mkdir(dir, { recursive: true })
const record = process.argv.includes('--record')
const { page: p, close } = await launch(false, record)
const video = p.video()
const started = Date.now()
let duration
const report = {}
const shot = async (name) => {
  console.log(name, Math.round((Date.now() - started) / 100) / 10)
  await p.screenshot({ path: dir + name + '.png' })
}
const read = () =>
  p.evaluate(() => {
    const { game, view } = arenaTest
    const d = view.director.damage
    const visible = [...view.director.actors.values()].filter((w) => w.body.isEnabled())
    return {
      ...d.counts,
      pieces: visible.length,
      turn: game.position.turn,
      markVertices: d.marks.getTotalVertices(),
      marksEnabled: d.marks.isEnabled(),
      dust: d.dust.getActiveCount(),
      debris: d.chips.getActiveCount(),
      smoke: d.ash.getActiveCount(),
      fx: view.scene.particleSystems.length,
      meshCount: view.scene.meshes.length,
      materials: view.scene.materials.length,
      first: d.counts.impacts ? Array.from(d.vertices.slice(0, 12)) : null,
      burn: d.counts.burns ? Array.from(d.vertices.slice(12, 24)) : null,
    }
  })
const settled = () =>
  p.waitForFunction(() => {
    const { view, game } = arenaTest
    return !game.locked && view.director.revision === game.revision
  })
async function move(name) {
  for (const i of moveIndices(name)) {
    const pt = await p.evaluate((i) => arenaTest.view.project(i), i)
    await p.mouse.click(...pt)
  }
}
async function focus(x, z, size, name, lift = 0.79, angle = -1.82) {
  await p.evaluate(
    ({ x, z, size, lift, angle }) => {
      const { camera: c } = arenaTest.view
      c.alpha = angle
      c.beta = Math.PI / 2 - lift
      c.target.set(x, 0, z)
      c.radius = 3.4
      c.fov = 2 * Math.atan(size / 6.8)
      c.targetScreenOffset.set(0, 0)
    },
    { x, z, size, lift, angle },
  )
  await p.waitForTimeout(350)
  await shot(name)
  await p.waitForTimeout(490)
}
const home = () =>
  p.evaluate(() => {
    const v = arenaTest.view
    v.camera.target.setAll(0)
    v.camera.radius = 17
    v.home()
  })

async function reset() {
  await p.click('#restart')
  await p.click('#confirm')
  await settled()
  await p.waitForTimeout(180)
  const state = await read()
  assert(!state.marksEnabled && !state.impacts && !state.burns && state.pieces === 24)
  return state
}

try {
  await useHammers(p)
  await p.waitForTimeout(680)
  report.opening = await read()
  assert.equal(report.opening.pieces, 24)
  await shot('opening')
  for (const side of ['Cyan', 'Amber'])
    await p.locator('#' + side).screenshot({ path: dir + side + '-card.png' })
  const projected = await p.evaluate(() => {
    const { view: v } = arenaTest
    return [v.project(42), v.project(17)]
  })
  assert(projected[0][1] > projected[1][1])
  await p.waitForTimeout(640)
  // The review camera uses the same board. The sparse setup leaves the
  // permanent strike marks unobstructed and allows a legal capture and burn.
  await p.evaluate((pos) => arenaTest.game.reset(pos), boardAt('Cyan', ['A1'], ['H8']))
  await settled()
  await focus(2.48, 0.47, 1.12, 'old', 1.07)
  await focus(0.22, -1.69, 1.65, 'cracks', 0.91)
  await focus(3.46, -2.32, 0.96, 'gravel', 0.58)
  await home()
  await p.evaluate(
    (pos) => arenaTest.game.reset(pos),
    boardAt('Cyan', ['A1', 'E3', 'G3'], ['D4', 'F4', 'H8']),
  )
  await settled()
  await p.waitForTimeout(500)
  await move('E3xC5')
  const contact = await freeze(p, 'CAPTURE_ANIMATION', 0.613)
  assert(contact.sparks > 0)
  assert.equal((await read()).impacts, 0)
  await resume(p)
  await freeze(p, 'CAPTURE_ANIMATION', 0.738)
  report.floor = await read()
  assert.equal(report.floor.impacts, 1)
  assert(report.floor.dust > 0 && report.floor.debris > 0)
  const point = await p.evaluate(() => arenaTest.view.director.contact.asArray())
  assert(Math.abs(point[1]) < 0.002)
  await shot('grounded')
  await resume(p)
  await settled()
  await p.waitForTimeout(410)
  await focus(point[0], point[2], 1.12, 'fresh', 1.17)
  await home()
  await p.waitForTimeout(420)
  await move('F4-E3')
  await freeze(p, 'BURN_ANIMATION', 0.51)
  await shot('fire')
  await resume(p)
  await settled()
  report.burned = await read()
  assert.equal(report.burned.burns, 1)
  assert(report.burned.smoke > 0)
  assert.deepEqual(report.burned.first, report.floor.first)
  const center = (axis) => [0, 3, 6, 9].reduce((a, i) => a + report.burned.burn[i + axis], 0) / 4
  assert(Math.abs(center(0) - 0.5) < 0.001 && Math.abs(center(2) + 1.5) < 0.001)
  await p.waitForTimeout(780)
  await focus(0.5, -1.5, 1.28, 'scorch', 1.14)
  await home()
  await p.waitForTimeout(380)
  await shot('both-marks')
  await reset()
  // Play the same 46 legal actions as the baseline profiler. The renderer
  // observes every turn. No direct placement of marks or particles.
  const results = await p.evaluate(async (moves) => {
    const { game: g, view: v } = arenaTest
    g.speed = 'reduced'
    const history = []
    for (const [from, to] of moves) {
      if (g.selected !== from) g.choose(from)
      if (!g.choose(to)) throw Error('Illegal replay ' + from + ' / ' + to)
      const { victim, burn, next } = g.action
      while (g.locked) await new Promise((r) => v.scene.onAfterRenderObservable.addOnce(() => r()))
      history.push({ victim, burn, chain: next.chain, ...v.director.damage.counts })
    }
    g.speed = 'cinematic'
    return history
  }, endgame.map(moveIndices))
  let impacts = 0,
    burns = 0
  for (const [i, step] of results.entries()) {
    if (step.victim !== null && step.chain === null) impacts++
    if (step.burn !== null) burns++
    assert.deepEqual([step.impacts, step.burns], [impacts, burns], endgame[i])
  }
  report.actions = results
  report.endgame = await read()
  assert.equal(report.endgame.pieces, 6)
  assert.equal(report.opening.fx, report.endgame.fx)
  assert.equal(report.endgame.markVertices, 96)
  await p.waitForTimeout(590)
  await shot('endgame')
  await p.waitForTimeout(850)
  report.restart = await reset()
  await shot('new-match')
  await p.waitForTimeout(1040)
  await writeFile(dir + 'damage.json', JSON.stringify(report, null, 2) + '\n')
  duration = (Date.now() - started) / 1000
} finally {
  await close()
}

if (record) {
  const path = await video.path()
  const total = Number(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path])
      .toString()
      .trim(),
  )
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-ss',
    String(Math.max(0, total - duration)),
    '-i',
    path,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '16',
    '-preset',
    'fast',
    '-movflags',
    '+faststart',
    dir + 'arena.mp4',
  ])
}
