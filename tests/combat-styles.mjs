import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { launch, freeze, resume } from './harness.mjs'
import { boardAt, scenarios } from './scenarios.ts'
import { startFilm, saveFilm } from './canvas-film.mjs'
import { moveIndices } from './endgame.mjs'

const dir = 'evidence/combat-styles/'
await mkdir(dir, { recursive: true })
const { page, close } = await launch()
const shot = (name) => page.screenshot({ path: dir + name + '.png' })
const click = async (square) =>
  page.mouse.click(...(await page.evaluate((i) => arenaTest.view.project(i), moveIndices(square)[0])))
const settled = (phase = 'READY') =>
  page.waitForFunction((phase) => {
    const { game, view } = arenaTest
    return game.phase === phase && view.director.revision === game.revision
  }, phase)
async function reset(position) {
  await page.evaluate((pos) => arenaTest.game.reset(pos), position)
  await settled()
}
async function select(from) {
  await click(from)
  await settled('SELECTED')
}
async function reload() {
  await page.reload()
  await page.click('#twoPlayers')
  await page.waitForFunction(() => document.querySelector('#loading').hidden && window.arenaTest)
  await settled()
}
async function setting(id, value) {
  await page.click('#settings')
  await page.selectOption('#' + id, value)
  await page.click('#done')
  await page.waitForFunction(() => arenaTest.game.revision === arenaTest.view.director.revision)
}
async function equipment(style) {
  const result = await page.evaluate(() => {
    const actors = [...arenaTest.view.director.actors.values()]
    const body = actors[0].body
    const joints = body.getVerticesData('matricesIndices')
    const indices = body.getIndices()
    return {
      count: actors.filter((w) => w.body.isEnabled()).length,
      shared: actors.every(
        (w) => w.body.geometry === body.geometry && w.body.subMeshes[0].indexCount === indices.length,
      ),
      fists: actors.every((w) => w.unarmed),
      weaponTriangles: indices.filter((i) => joints[i * 4] === 4).length / 3,
      style: arenaTest.view.director.combatStyle,
    }
  })
  assert.equal(result.style, style)
  assert(result.shared && result.count > 0)
  assert.equal(result.fists, style === 'fists')
  assert.equal(result.weaponTriangles, style === 'fists' ? 0 : 3088)
  return result
}
const camera = () =>
  page.evaluate(() => {
    const c = arenaTest.view.scene.activeCamera
    return [c.name, c.alpha, c.beta, c.radius, c.fov, ...c.target.asArray(), c.targetScreenOffset.y]
  })
const position = (side, queen = false, opponentQueen = false) => {
  const cyan = side === 'Cyan'
  const crowns = [queen && (cyan ? 'E3' : 'C5'), opponentQueen && 'D4'].filter(Boolean)
  return cyan
    ? boardAt(side, ['E3', 'A1', 'G1'], ['D4', 'H8', 'C7'], crowns)
    : boardAt(side, ['D4', 'A1', 'G1'], ['C5', 'H8', 'A7'], crowns)
}
const report = { captures: [] }

// Observe the live frame on which sound, impact, and recoil start, without
// stopping the render loop or changing the simulation clock.
async function observe() {
  await page.evaluate(() => {
    const { game, view, audio } = arenaTest
    const cue = audio.cue.bind(audio)
    audio.cue = (name) => {
      if (game.phase === 'CAPTURE_ANIMATION') window.trace.cues.push([name, game.progress])
      cue(name)
    }
    view.scene.onAfterRenderObservable.add(() => {
      if (game.phase !== 'CAPTURE_ANIMATION') return
      const trace = window.trace
      trace.firstFrame ??= performance.now()
      const d = view.director
      const actor = (i) => d.actors.get(game.position.board[i].id)
      const a = actor(game.action.from),
        b = actor(game.action.victim)
      const t = game.progress
      const bones = a.body.skeleton.bones
      const tilt = Math.hypot(b.body.rotation.x, b.body.rotation.z)
      if (d.effects.trail.mesh.isEnabled()) trace.trail = true
      if (t < 0.6) {
        trace.preTilt = Math.max(trace.preTilt, tilt)
        if (t > 0.4 && t < 0.455) {
          trace.load = [bones[11].position.z, bones[0].rotation.y, bones[10].position.z]
        }
      } else if (!trace.hit) {
        const point = a.body.position.clone().set(-0.03, 0, 0)
        const glove = bones[10].getAbsolutePositionFromLocal(point, a.body)
        trace.hit = {
          t,
          tilt,
          msFromFirstFrame: Math.round(performance.now() - trace.firstFrame),
          height: a.body.scaling.y,
          crown: a.crown.isEnabled(),
          camera: view.scene.activeCamera.name,
          power: [bones[11].position.z, bones[0].rotation.y, bones[10].position.z],
          targetHeight: d.contact.y / b.body.scaling.y,
          distance: Math.hypot(d.contact.x - b.body.position.x, d.contact.z - b.body.position.z),
          offset: glove.subtract(d.contact).length(),
          pulse: d.effects.pulse.isEnabled(),
          message: document.querySelector('#message').textContent,
        }
      }
      if (t > 0.62 && t < 0.68) trace.sparks = Math.max(trace.sparks, d.effects.sparks.getActiveCount())
      if (t >= 0.7 && t < 0.74) trace.pullback ??= bones[10].position.z
      if (t > 0.86) trace.recovered = bones[10].position.z
    })
  })
}

async function capture(style, side, queen, to, chain = false) {
  const home = await camera()
  await page.evaluate(() => {
    window.trace = { cues: [], preTilt: 0, sparks: 0, trail: false }
  })
  await click(to)
  await settled(chain ? 'CHAIN_CAPTURE' : 'READY')
  assert.deepEqual(await camera(), home)
  const trace = await page.evaluate(() => ({
    ...window.trace,
    impacts: arenaTest.view.director.damage.counts.impacts,
  }))
  delete trace.firstFrame
  const { hit } = trace
  const fists = style === 'fists'
  assert.equal(hit.camera, 'combat')
  assert.equal(hit.crown, queen)
  assert.equal(hit.height, queen ? 1.15 : 1)
  assert.equal(hit.message, fists ? 'מכת אגרוף!' : 'מכת פטיש!')
  assert(hit.pulse && trace.sparks > 0 && hit.distance < 0.36)
  assert.equal(trace.trail, !fists)
  assert.equal(trace.impacts, chain ? 0 : 1)
  const hits = trace.cues.filter(([name]) => name === 'punch' || name === 'strike')
  assert.deepEqual(hits, [[fists ? 'punch' : 'strike', hit.t]])
  const grunts = trace.cues.filter(([name]) => name === 'grunt')
  assert.equal(grunts.length, fists ? 1 : 0)
  if (fists) assert(grunts[0][1] < hit.t)
  assert(hit.t >= 0.6 && hit.t < 0.65)
  if (fists) {
    assert(trace.preTilt < 0.001 && hit.tilt > 0.01)
    assert(hit.offset < 0.001 && hit.distance < 0.19)
    assert(hit.targetHeight > 0.79 && hit.targetHeight < 0.87)
    assert(hit.power[0] - trace.load[0] > 0.11)
    assert(trace.load[1] - hit.power[1] > 1.1)
    // The elbow has already folded before the defender reaches the floor.
    assert(hit.power[2] - trace.pullback > 0.05)
    assert(hit.power[2] - trace.load[2] > 0.17 && trace.recovered < 0.3)
  }
  console.log('PASS', style, side, queen ? 'queen' : 'warrior', to, hit.t)
  report.captures.push({ style, side, queen, to, ...trace })
}

try {
  report.default = await equipment('fists')
  assert.equal(report.default.count, 24)
  await shot('fists')
  await select('C3')
  const state = () =>
    page.evaluate(() => {
      const { game } = arenaTest
      return [game.position, game.selected, game.choices, game.phase, game.revision]
    })
  const before = await state()
  await page.click('#settings')
  assert.match(await page.locator('label:has(#combatStyle)').textContent(), /סגנון קרב/)
  assert.deepEqual(await page.locator('#combatStyle option').allTextContents(), ['אגרופים', 'פטישים'])
  assert.equal(await page.inputValue('#combatStyle'), 'fists')
  await shot('settings')
  await page.selectOption('#combatStyle', 'hammers')
  await page.click('#done')
  await settled('SELECTED')
  assert.deepEqual(await state(), before)
  report.restored = await equipment('hammers')
  await reload()
  await equipment('hammers')
  await shot('hammers')
  await setting('combatStyle', 'fists')
  await reload()
  await equipment('fists')
  for (const language of ['en', 'he-IL']) {
    const he = language === 'he-IL'
    await setting('language', language)
    await page.click('#guide')
    const guide = await page.innerText('#content')
    assert.match(guide, he ? /מה מלכה יכולה לעשות/ : /What can a queen do/)
    assert.doesNotMatch(guide, /מלך|מלכים|\bkings?\b/i)
    await page.click('#done')
    for (const side of ['Cyan', 'Amber'])
      assert.match(await page.textContent('#' + side), he ? /מלכות/ : /Queens/)
    await reset(scenarios['walk-crown']())
    await select('C7')
    await click('D8')
    const mid = await freeze(page, 'PROMOTION_ANIMATION', 0.5)
    assert(mid.crown && mid.height > 1 && mid.height < 1.15)
    await resume(page)
    await settled()
    assert.match(await page.innerText('#message'), he ? /הפך למלכה/ : /New queen/)
    assert.equal(await page.locator('#Cyan strong').last().textContent(), '1')
    if (he) await shot('queen')
    await reset(boardAt('Cyan', ['C3'], ['H6'], ['C3']))
    await select('C3')
    await page.locator('canvas').focus()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowRight')
    assert.match(await page.textContent('#sr'), he ? /מלכה כחולה/ : /Cyan queen/)
  }
  await observe()
  for (const style of ['fists', 'hammers']) {
    await setting('combatStyle', style)
    for (const side of ['Cyan', 'Amber']) {
      for (const queen of [false, true]) {
        await reset(position(side, queen, !queen))
        await equipment(style)
        await select(side === 'Cyan' ? 'E3' : 'C5')
        await capture(style, side, queen, side === 'Cyan' ? 'C5' : 'E3')
      }
    }
    await reset(scenarios['king-chain']())
    await select('A1')
    await capture(style, 'Cyan', true, 'E5', true)
    await capture(style, 'Cyan', true, 'H2')
  }
  await setting('combatStyle', 'fists')
  await reset(scenarios['amber-chain']())
  await select('C5')
  await capture('fists', 'Amber', false, 'E3', true)
  await capture('fists', 'Amber', false, 'G5')
  await writeFile(dir + 'combat.json', JSON.stringify(report, null, 2) + '\n')
  if (process.argv.includes('--record')) {
    // Two consecutive legal turns. The Amber queen answers from a distance.
    await reset(boardAt('Cyan', ['E3', 'A1', 'G1'], ['D4', 'H8', 'A7'], ['A7']))
    await select('E3')
    await page.waitForFunction(() => arenaTest.audio.ctx.state === 'running')
    await startFilm(page, true)
    await page.waitForTimeout(550)
    await click('C5')
    await settled()
    assert.equal(await page.evaluate(() => arenaTest.game.position.side), 'Amber')
    await page.waitForTimeout(450)
    await select('A7')
    await page.waitForTimeout(490)
    await click('D4')
    await settled()
    assert.equal(await page.evaluate(() => arenaTest.game.position.side), 'Cyan')
    await page.waitForTimeout(600)
    await saveFilm(page, 'punch', dir + 'punch.mp4')
  }
} finally {
  await close()
}
