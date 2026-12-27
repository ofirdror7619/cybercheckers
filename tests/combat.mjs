import { launch, freeze, resume, useHammers } from './harness.mjs'
import { boardAt } from './scenarios.ts'
import { coordinate } from '../src/game/rules.ts'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const names = Array.from({ length: 64 }, (_, i) => coordinate(i))
const dir = 'evidence/arena/'
await mkdir(dir, { recursive: true })
const { page: p, close } = await launch()
const shot = (name) => p.screenshot({ path: dir + name + '.png' })
const camera = () =>
  p.evaluate(() => {
    const { scene, zoom } = arenaTest.view
    const c = scene.activeCamera
    return [
      c.name,
      c.alpha,
      c.beta,
      c.radius,
      c.fov,
      ...c.target.asArray(),
      c.targetScreenOffset.y,
      zoom,
    ]
  })
const settled = (phase = 'READY') =>
  p.waitForFunction((phase) => {
    const { game, view } = arenaTest
    return game.phase === phase && game.revision === view.director.revision
  }, phase)
const click = async (name) =>
  p.mouse.click(...(await p.evaluate((i) => arenaTest.view.project(i), names.indexOf(name))))
const stage = boardAt('Cyan', ['E3', 'A1', 'G1'], ['D4', 'H8', 'C7'])
const report = {}
async function reset(pos = stage) {
  await p.evaluate((pos) => {
    const { game, audio } = arenaTest
    game.reset(pos)
    if (!window.cues) {
      const play = audio.cue.bind(audio)
      audio.cue = (name) => {
        window.cues.push([name, game.progress])
        play(name)
      }
    }
    window.cues = []
  }, pos)
  await settled()
}
async function begin(from = 'E3', to = 'C5') {
  await click(from)
  await settled('SELECTED')
  await click(to)
}
async function frame(name, t) {
  const sample = await freeze(p, 'CAPTURE_ANIMATION', t)
  sample.camera = await camera()
  sample.damage = await p.evaluate(() => {
    const d = arenaTest.view.director.damage
    return { ...d.counts, dust: d.dust.getActiveCount(), chips: d.chips.getActiveCount() }
  })
  if (name) {
    await shot(name)
    report[name] = sample
    console.log(name, sample.t, sample.camera[0], sample.dist, sample.sparks)
  }
  assert(sample.locked)
  return sample
}
try {
  await useHammers(p)
  await reset()
  const home = await camera()
  await begin()
  for (const [name, t] of [
    ['anticipation', 0.325],
    ['wind-up', 0.481],
    ['swing', 0.546],
    ['contact', 0.627],
    ['follow-through', 0.682],
    ['floor', 0.738],
    ['reaction', 0.771],
    ['recovery', 0.813],
  ]) {
    await frame(name, t)
    await resume(p)
  }
  await settled()
  await shot('restored')
  assert.deepEqual(await camera(), home)
  report.cues = await p.evaluate(() => window.cues)
  console.log(report.cues)
  assert.equal(report.swing.sparks, 0)
  assert.deepEqual(report.contact.damage, { impacts: 0, burns: 0, dust: 0, chips: 0 })
  assert.deepEqual(report.floor.damage, { impacts: 1, burns: 0, dust: 19, chips: 11 })
  assert.equal(report.recovery.damage.impacts, 1)
  assert(report.contact.sparks > 0 && report.contact.dist < 0.36)
  assert(report.contact.camera[0] === 'combat')
  function soundSequence(cues) {
    const order = cues.filter(([name]) => ['swing', 'strike', 'fall'].includes(name))
    assert.deepEqual(
      order.map(([name]) => name),
      ['swing', 'strike', 'fall'],
    )
    assert(order[1][1] >= 0.6 && order[1][1] < 0.65)
    assert(order[2][1] >= 0.777)
  }
  soundSequence(report.cues)
  await reset(boardAt('Cyan', ['C3', 'G1'], ['D4', 'H8']))
  await begin('C3', 'E5')
  await frame('reverse', 0.628)
  await resume(p)
  await settled()
  await p.evaluate(() => {
    const { game } = arenaTest
    game.reset()
    for (const sq of [42, 35, 17, 26]) {
      game.choose(sq)
      if (game.action) game.finish()
    }
  })
  await settled()
  await begin('D4', 'B6')
  await frame('crowd', 0.628)
  await resume(p)
  await settled()

  // Capture the real-time WebGL stream with the same master audio bus heard in play.
  async function film(amber = false) {
    await reset(amber ? boardAt('Amber', ['D4', 'A1', 'G1'], ['C5', 'H8', 'A7']) : stage)
    await click(amber ? 'C5' : 'E3')
    await settled('SELECTED')
    await p.waitForFunction(
      () => arenaTest.audio.samples.strike.buffer && arenaTest.audio.ctx.state === 'running',
    )
    await p.evaluate(() => {
      const { ctx, master } = arenaTest.audio
      const mix = ctx.createMediaStreamDestination()
      master.connect(mix)
      const stream = document.querySelector('#arena').captureStream(60)
      stream.addTrack(mix.stream.getAudioTracks()[0])
      const rec = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp9,pcm',
        videoBitsPerSecond: 20000000,
      })
      const data = []
      rec.ondataavailable = (e) => data.push(e.data)
      window.finishMovie = () =>
        new Promise((resolve) => {
          rec.onstop = () => {
            master.disconnect(mix)
            for (const track of stream.getTracks()) track.stop()
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result.split(',')[1])
            reader.readAsDataURL(new Blob(data))
          }
          rec.stop()
        })
      rec.start()
    })
    await p.waitForTimeout(580)
    await click(amber ? 'E3' : 'C5')
    await settled()
    await p.waitForTimeout(640)
    const data = await p.evaluate(() => window.finishMovie())
    const raw = '.local/capture.webm'
    await writeFile(raw, Buffer.from(data, 'base64'))
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-i',
      raw,
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '60',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      dir + (amber ? 'amber-attack.mp4' : 'attack.mp4'),
    ])
  }
  if (process.argv.includes('--record')) {
    await film()
    await film(true)
  }

  report.edges = []
  for (const [from, victim, to] of [
    ['A1', 'B2', 'C3'],
    ['H8', 'G7', 'F6'],
    ['F2', 'G3', 'H4'],
    ['C7', 'B6', 'A5'],
  ]) {
    await reset(boardAt('Cyan', [from], [victim, 'A7'], [from, victim]))
    // Avoid a second jump beyond the test target.
    await begin(from, to)
    const x = await frame('edge-' + from, 0.615)
    assert(x.crown && x.hammer === 1.25 && x.height === 1.15)
    assert(x.sparks > 0 && x.camera[0] === 'combat' && x.dist < 0.37)
    report.edges.push({ from, to, ...x })
    await resume(p)
    const floor = await frame(null, 0.742)
    assert.equal(floor.damage.impacts, 1)
    await p.evaluate(() => arenaTest.game.finish())
    await resume(p)
    await settled()
    assert.deepEqual(await camera(), home)
  }
  await reset(boardAt('Cyan', ['C3'], ['D4', 'F4', 'H8']))
  await begin('C3', 'E5')
  for (const next of ['CHAIN_CAPTURE', 'READY']) {
    const jump = await frame(null, 0.605)
    assert(jump.camera[0] === 'combat' && jump.camera[3] > report.contact.camera[3])
    await resume(p)
    await settled(next)
    const count = await p.evaluate(() => arenaTest.view.director.damage.counts.impacts)
    assert.equal(count, next === 'CHAIN_CAPTURE' ? 0 : 1)
    assert.deepEqual(await camera(), home)
    if (next === 'CHAIN_CAPTURE') await click('G3')
  }
  await reset()
  await p.evaluate(() => {
    const { view: v } = arenaTest
    v.rotationEnabled = true
    v.orbit(-104, 23)
    v.scale(1.12)
  })
  await p.waitForTimeout(75)
  const rotated = await camera()
  assert.notDeepEqual(rotated, home)
  await begin()
  const held = await frame(null, 0.608)
  assert(held.camera[0] === 'combat')
  await p.mouse.click(955, 509)
  await p.mouse.wheel(0, 200)
  assert.equal(await p.evaluate(() => arenaTest.game.choose(42)), false)
  await resume(p)
  const after = await frame(null, 0.637)
  assert.deepEqual(held.head, after.head)
  await resume(p)
  await settled()
  assert.deepEqual(await camera(), rotated)
  report.restoredOrbit = rotated
  // Cancel, interrupt the camera, and fault a single visual frame.
  for (const mode of ['reset', 'interrupt', 'fault']) {
    await reset()
    await begin()
    await frame(null, 0.33)
    await p.evaluate((mode) => {
      const { game, view } = arenaTest
      if (mode === 'reset') game.reset()
      if (mode === 'interrupt') view.combat.setEnabled(false)
      if (mode === 'fault') {
        const combat = view.combat
        combat.setEnabled(true)
        const next = combat.update
        combat.update = () => {
          combat.update = next
          throw Error('Simulated camera interruption')
        }
      }
    }, mode)
    await resume(p)
    await settled()
    assert.deepEqual(await camera(), rotated)
    const state = await p.evaluate(() => [arenaTest.game.locked, arenaTest.game.position.turn])
    assert.deepEqual(state, [false, mode === 'reset' ? 1 : 2])
  }
  await p.click('#settings')
  assert(await p.locator('#combatCamera').isChecked())
  assert((await p.locator('label:has(#combatCamera)').innerText()).includes('מצלמת קרב קולנועית'))
  await shot('settings')
  await p.uncheck('#combatCamera')
  await p.click('#done')
  await p.reload()
  await p.click('#twoPlayers')
  await p.waitForFunction(() => window.arenaTest && document.querySelector('#loading').hidden)
  assert.equal(await p.evaluate(() => arenaTest.view.combat.enabled), false)
  await reset()
  const disabled = await camera()
  await begin()
  const fixed = await frame('disabled', 0.618)
  assert.deepEqual(fixed.camera, disabled)
  assert(fixed.sparks > 0 && fixed.dist < 0.36)
  await resume(p)
  await settled()
  soundSequence(await p.evaluate(() => window.cues))
  assert.deepEqual(await camera(), disabled)
  await writeFile(dir + 'camera.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await close()
}
