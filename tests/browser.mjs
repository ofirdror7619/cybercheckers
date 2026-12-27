import { he } from '../src/i18n/he-IL.ts'
import { freeze, launch, resume, useHammers } from './harness.mjs'
import { opening, turnStart } from '../src/game/rules.ts'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const results = []
const pass = (message) => {
  results.push(message)
  console.log('PASS', message)
}
const { page: p, browser, close } = await launch()
const version = browser.version()
const point = (i) => p.evaluate((i) => arenaTest.view.project(i), i)
const click = async (i) => p.mouse.click(...(await point(i)))
const tap = async (i) => p.touchscreen.tap(...(await point(i)))
const phase = (stage) => p.waitForFunction((s) => arenaTest.game.phase === s, stage)
const play = async (a, b) => {
  await click(a)
  await click(b)
}
const state = () =>
  p.evaluate(() => {
    const { game: g, view: v } = arenaTest
    return {
      phase: g.phase,
      selected: g.selected,
      turn: g.position.turn,
      side: g.position.side,
      board: g.position.board,
      burn: g.last?.burn,
      threats: g.position.threats,
      king: g.position.board.filter((b) => b?.king).length,
      visible: [...v.director.actors.values()].filter((w) => w.body.isEnabled()).length,
    }
  })
const shot = (name) => p.screenshot({ path: 'evidence/' + name + '.png' })
const ready = () => phase('READY')
async function reset(cyan, amber) {
  const initial = opening()
  if (cyan) {
    const board = Array(64).fill(null)
    for (const [s, positions] of [
      ['Cyan', cyan],
      ['Amber', amber],
    ]) {
      const army = initial.board.filter((b) => b?.side === s)
      positions.forEach((square, i) => (board[square] = army[i]))
    }
    await p.evaluate((pos) => arenaTest.game.reset(pos), turnStart(board, 'Cyan'))
  } else await p.evaluate(() => arenaTest.game.reset())
  await p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
}
async function strike(name) {
  const raise = await freeze(p, 'CAPTURE_ANIMATION', 0.46)
  if (name) await shot(name + '-windup')
  await resume(p)
  const hit = await freeze(p, 'CAPTURE_ANIMATION', 0.625)
  if (name) await shot(name + '-impact')
  await resume(p)
  console.log('Hammer head', raise, hit)
  assert(raise.head[1] > 1.14 && hit.head[1] < 1.01 && raise.dist > 0.8 && hit.dist < 0.36)
  assert(hit.sparks > 0)
}
const restart = async () => {
  await p.click('#restart')
  await p.click('#confirm')
  await ready()
}
const warm = async () => {
  await play(42, 35)
  await ready()
  await play(17, 26)
  await ready()
  assert.deepEqual((await state()).threats, [35])
}
let startPoint, endPoint
try {
  await useHammers(p)
  await p.evaluate(() => {
    const { audio, game } = arenaTest
    const cue = audio.cue.bind(audio)
    arenaTest.cues = []
    audio.cue = (type, speed) => {
      if (type === 'strike' || type === 'burn') arenaTest.cues.push({ type, at: game.progress })
      cue(type, speed)
    }
  })
  startPoint = await point(42)
  endPoint = await point(35)
  const openingZoom = await p.evaluate(() => arenaTest.view.zoom)
  assert.equal(openingZoom, 0.93)
  assert.equal((await state()).visible, 24)
  await shot('opening')
  await p.click('#guide')
  assert((await p.innerText('#content')).includes(he.help.burnTitle))
  await p.keyboard.press('Escape')
  await p.click('#sound')
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'false')
  assert(await p.evaluate(() => arenaTest.audio.music.paused))
  await p.click('#sound')
  await p.waitForFunction(() => arenaTest.audio.music.currentTime > 0 && !arenaTest.audio.music.paused)
  await p.evaluate(() => {
    const { music } = arenaTest.audio
    music.currentTime = music.duration - 0.5
  })
  await p.waitForFunction(() => {
    const { music } = arenaTest.audio
    return !music.paused && !music.seeking && music.currentTime > 0.05 && music.currentTime < 2
  })
  pass('Music pauses on mute and loops back to the start after the last half second')
  await play(42, 35)
  await phase('MOVE_ANIMATION')
  await click(17)
  await click(26)
  await click(44)
  await ready()
  assert.equal((await state()).turn, 2)
  assert.equal((await state()).board[35].id, 42)
  await play(17, 26)
  await ready()
  assert.equal(await p.innerText('#message'), he.warning)
  await click(35)
  await phase('SELECTED')
  await shot('choices')
  await click(17)
  await strike('capture')
  await ready()
  const captured = await state()
  assert.equal(captured.board[26], null)
  assert.equal(captured.board[17].id, 42)
  assert.equal(captured.burn, null)
  assert.equal(captured.visible, 23)
  pass(
    '24 visible warriors, rules and sound controls, real mouse moves, rapid clicks, legal highlights and physical hammer strike',
  )
  assert.deepEqual(captured.threats, [8, 10])
  await play(21, 28)
  await phase('BURN_ANIMATION')
  await click(42)
  assert.equal((await state()).side, 'Amber')
  await ready()
  const burned = await state()
  assert.equal(burned.burn, 8)
  assert.equal(burned.board[8], null)
  assert.equal(burned.board[28].id, 21)
  assert.equal(burned.visible, 22)
  pass('A different walker burns only the lowest eligible index')
  await restart()
  await warm()
  await play(35, 28)
  const fire = await freeze(p, 'BURN_ANIMATION', 0.51)
  console.log('Burn frame', fire)
  assert(fire.flame > 0 && fire.smoke > 0 && fire.sparks > 0)
  assert.equal((await state()).visible, 24)
  assert.equal((await state()).side, 'Cyan')
  await shot('burn')
  await resume(p)
  await click(19)
  await phase('BURN_ANIMATION')
  await ready()
  assert.equal((await state()).burn, 28)
  assert.equal((await state()).board[28], null)
  assert.equal((await state()).turn, 4)
  pass(
    'Evasion burns the mover at destination with live flame, smoke and sparks before removal, locked until the next turn',
  )
  await reset([42, 46], [35, 21, 1])
  await play(42, 28)
  await strike()
  await phase('CHAIN_CAPTURE')
  await click(46)
  assert.equal((await state()).selected, 28)
  assert.equal(await p.innerText('#message'), he.continueJump('\u2066E5\u2069'))
  await shot('continuation')
  await click(14)
  await strike()
  await ready()
  assert.equal((await state()).turn, 2)
  assert.equal((await state()).visible, 3)
  pass('Two forced jumps, two confirmed impacts, one turn')
  const cues = await p.evaluate(() => arenaTest.cues)
  assert.deepEqual(
    cues.map((c) => c.type),
    ['strike', 'burn', 'burn', 'strike', 'strike'],
  )
  for (const cue of cues) {
    const target = cue.type === 'strike' ? 0.6 : 0.19
    assert(cue.at >= target && cue.at < target + 0.06)
  }
  pass('One synchronized sound trigger per strike and per burn')
  await reset([17], [10, 14])
  await play(17, 3)
  await ready()
  assert.equal((await state()).king, 1)
  assert.equal((await state()).side, 'Amber')
  assert(
    await p.evaluate(() => {
      const w = arenaTest.view.director.actors.get(40)
      return (
        w.crown.isEnabled() && w.body.scaling.y > 1 && w.body.skeleton.bones[4].getScale().x > 1
      )
    }),
  )
  await shot('king')
  await reset([42], [35])
  await play(42, 33)
  await phase('BURN_ANIMATION')
  await restart()
  assert.deepEqual((await state()).board, opening().board)
  await reset([42], [35])
  await play(42, 28)
  await phase('GAME_OVER')
  assert.equal(await p.innerText('#title'), he.winner.Cyan)
  await p.click('#confirm')
  await ready()
  assert(
    await p.evaluate(() => {
      const w = arenaTest.view.director.actors.get(40)
      return (
        !w.crown.isEnabled() &&
        w.body.scaling.y === 1 &&
        w.body.skeleton.bones[4].getScale().x === 1
      )
    }),
  )
  pass('Promotion, visible crown, restart during fire, elimination and play again')
  await p.click('#settings')
  await p.selectOption('#speed', 'reduced')
  await p.selectOption('#quality', 'low')
  await p.click('#done')
  await p.locator('canvas').focus()
  // Find the current keyboard square at the top left, then walk to C3.
  for (let j = 0; j < 8; j++) {
    await p.keyboard.press('ArrowUp')
    await p.keyboard.press('ArrowLeft')
  }
  for (let j = 0; j < 5; j++) await p.keyboard.press('ArrowDown')
  for (let j = 0; j < 2; j++) await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Enter')
  assert.equal((await state()).selected, 42)
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Space')
  await ready()
  assert.equal((await state()).board[35].id, 42)
  await p.click('#settings')
  await p.selectOption('#quality', 'balanced')
  await p.click('#done')
  await restart()
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(230)
  await shot('mobile')
  const touch = await p.context().newCDPSession(p)
  const rendered = () =>
    p.evaluate(
      () => new Promise((resolve) => arenaTest.view.scene.onAfterRenderObservable.addOnce(() => resolve())),
    )
  async function swipe() {
    for (const [type, touchPoints] of [
      ['touchStart', [{ x: 140, y: 440 }]],
      ['touchMove', [{ x: 180, y: 460 }]],
      ['touchMove', [{ x: 245, y: 480 }]],
      ['touchEnd', []],
    ]) {
      await touch.send('Input.dispatchTouchEvent', { type, touchPoints })
      await rendered()
    }
  }
  const mobileStart = await point(42)
  await swipe()
  assert.deepEqual(await point(42), mobileStart)
  assert(await p.isDisabled('#reset'))
  await p.tap('#rotate')
  assert.equal(await p.getAttribute('#rotate', 'aria-pressed'), 'true')
  await swipe()
  assert(await p.isEnabled('#reset'))
  assert.notDeepEqual(await point(42), mobileStart)
  await p.tap('#reset')
  await rendered()
  await touch.detach()
  assert(await p.isHidden('#drag'))
  await tap(42)
  await tap(35)
  await ready()
  assert.equal((await state()).board[35].id, 42)
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForTimeout(230)
  await tap(17)
  await tap(26)
  await ready()
  assert.deepEqual((await state()).threats, [35])
  await tap(35)
  await tap(28)
  await ready()
  assert.equal((await state()).burn, 28)
  pass('Keyboard, touch in portrait and landscape, resize, reduced motion and quality switching')
  await p.setViewportSize({ width: 1440, height: 900 })
  await p.waitForTimeout(200)
  const wheel = async (delta, expected) => {
    await p.mouse.wheel(0, delta)
    await p.waitForFunction((z) => Math.abs(arenaTest.view.zoom - z) < 1e-9, expected)
    await rendered()
  }
  const oneStepOut = openingZoom * Math.exp(0.073)
  await p.mouse.move(720, 450)
  await wheel(250, oneStepOut)
  await restart()
  await rendered()
  assert.equal(await p.evaluate(() => arenaTest.view.zoom), openingZoom)
  const original = await point(42)
  async function dragBoard() {
    await p.mouse.move(680, 440)
    await p.mouse.down()
    await p.mouse.move(877, 486, { steps: 8 })
    await p.mouse.up()
    await rendered()
  }
  assert.equal(await p.getAttribute('#rotate', 'aria-pressed'), 'false')
  assert(await p.isHidden('#drag'))
  assert(await p.isDisabled('#reset'))
  await dragBoard()
  assert.deepEqual(await point(42), original)
  assert.equal((await state()).selected, null)
  await wheel(250, oneStepOut)
  const zoomed = await point(42)
  assert.notDeepEqual(zoomed, original)
  await wheel(-250, openingZoom)
  assert.deepEqual(await point(42), original)
  await wheel(250, oneStepOut)
  pass('Opening and new games use the closest wheel zoom and a round trip restores the same view')
  assert(await p.isDisabled('#reset'))
  await p.keyboard.press('r')
  assert.deepEqual(await point(42), zoomed)
  await p.click('#rotate')
  assert.equal(await p.getAttribute('#rotate', 'aria-pressed'), 'true')
  assert(await p.isVisible('#drag'))
  assert(await p.isDisabled('#reset'))
  await dragBoard()
  const rotated = await point(42)
  assert.notDeepEqual(rotated, zoomed)
  assert(await p.isEnabled('#reset'))
  await shot('orbit')
  await p.click('#rotate')
  assert(await p.isHidden('#drag'))
  await dragBoard()
  assert.deepEqual(await point(42), rotated)
  await p.click('#reset')
  await p.waitForTimeout(100)
  assert.deepEqual(await point(42), original)
  assert(await p.isDisabled('#reset'))
  await p.click('#rotate')
  await dragBoard()
  await p.keyboard.press('r')
  await rendered()
  assert.deepEqual(await point(42), original)
  assert(await p.isDisabled('#reset'))
  assert(await p.isHidden('#drag'))
  pass('Rotation starts locked for mouse and touch, zoom alone leaves reset disabled, reset relocks the board')
  await p.click('#settings')
  await p.selectOption('#quality', 'high')
  await p.selectOption('#speed', 'cinematic')
  await p.click('#done')
  await play(42, 35)
  await phase('MOVE_ANIMATION')
  await p.evaluate(() => {
    const ext = document
      .querySelector('canvas')
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context')
    ext.loseContext()
    setTimeout(() => ext.restoreContext(), 350)
  })
  await p.waitForFunction(() => !document.querySelector('#loading').hidden)
  assert.equal(await p.innerText('#loadText'), he.restoring)
  await p.waitForFunction(() => document.querySelector('#loading').hidden)
  await ready()
  await p.waitForTimeout(470)
  assert.equal((await state()).turn, 2)
  await play(17, 26)
  await ready()
  assert.equal((await state()).turn, 3)
  pass('Orbit, zoom, reset, WebGL context loss mid-move, one commit, next move accepted')
  const counts = await p.evaluate(async () => {
    const { game: g, view: v } = arenaTest
    const s = v.scene
    const sample = () => [
      s.meshes.length,
      s.skeletons.length,
      s.animationGroups.length,
      s.materials.length,
      s.textures.length,
      s.particleSystems.length,
    ]
    const board = g.position
    let first
    for (let i = 0; i < 30; i++) {
      g.reset(board)
      g.choose(35)
      g.choose(17)
      g.tick(740)
      await new Promise(requestAnimationFrame)
      g.reset()
      await new Promise(requestAnimationFrame)
      if (i === 4) first = sample()
    }
    return [first, sample()]
  })
  assert.deepEqual(counts[0], counts[1])
  pass('30 capture interruptions and resets with stable resource counts ' + counts[1].join('/'))
  const imported = await p.evaluate(async () => {
    const { view, importModel } = arenaTest
    // Minimal original triangle in an in-memory glTF 2.0 binary container.
    const geo = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
    const json = JSON.stringify({
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [
        {
          bufferView: 0,
          componentType: 5126,
          count: 3,
          type: 'VEC3',
          min: [0, 0, 0],
          max: [1, 1, 0],
        },
      ],
      bufferViews: [{ buffer: 0, byteLength: geo.byteLength }],
      buffers: [{ byteLength: geo.byteLength }],
    })
    const size = Math.ceil(json.length / 4) * 4
    const glb = new File(
      [
        new Uint32Array([0x46546c67, 2, 28 + size + geo.byteLength, size, 0x4e4f534a]),
        json.padEnd(size),
        new Uint32Array([geo.byteLength, 0x004e4942]),
        geo,
      ],
      'triangle.glb',
    )
    const container = await importModel(view.scene, glb)
    const vertices = container.meshes.reduce((n, m) => n + m.getTotalVertices(), 0)
    container.dispose()
    return vertices
  })
  assert.equal(imported, 3)
  pass('Babylon glTF loader imports and disposes a three-vertex binary GLB')
} finally {
  await close()
}

const prod = await launch(true)
try {
  const page = prod.page
  assert.equal(await page.evaluate(() => !!window.arenaTest), false)
  await page.goto(new URL('?scenario=amber-chain', page.url()).href)
  await page.click('#twoPlayers')
  await page.waitForFunction(() => document.querySelector('#loading').hidden)
  assert.equal(await page.innerText('#who'), he.who.Cyan)
  assert.equal(await page.locator('#Cyan strong').first().innerText(), '12')
  await page.mouse.click(...startPoint)
  await page.mouse.click(...endPoint)
  await page.waitForFunction(
    (expected) => document.querySelector('#who').textContent === expected,
    he.who.Amber,
  )
  pass('Production ignores scenario URLs and accepts moves without test hooks')
} finally {
  await prod.close()
}
await writeFile(
  'evidence/browser.json',
  JSON.stringify({ chrome: version, checks: results }, null, 2) + '\n',
)
