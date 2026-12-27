import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { launch, freeze, resume } from './harness.mjs'
import { beforeCrown } from './computer-position.mjs'
import { scenarios } from './scenarios.ts'
import { he } from '../src/i18n/he-IL.ts'
import { coordinate, opening, plan } from '../src/game/rules.ts'
import { turns } from '../src/game/turns.ts'

const dir = 'evidence/phase3/'
await mkdir(dir, { recursive: true })
const { page: p, browser, close } = await launch(false, false, true)
const report = { chrome: browser.version(), cpu: cpus()[0].model, checks: [], matches: [] }
const pass = (text) => {
  console.log('PASS', text)
  report.checks.push(text)
}
const shot = (name) => p.screenshot({ path: dir + name + '.png' })
const point = (i) => p.evaluate((i) => arenaTest.view.project(i), i)
const click = async (i) => p.mouse.click(...(await point(i)))
const ready = () =>
  p.waitForFunction(() => window.arenaTest && document.querySelector('#loading').hidden)
const handoff = () =>
  p.waitForFunction(() => {
    const { game, view } = arenaTest
    return !game.computerTurn && !game.action && game.revision === view.director.revision
  })
const stage = (phase) => p.waitForFunction((phase) => arenaTest.game.phase === phase, phase)
async function load(position) {
  await p.evaluate((position) => arenaTest.game.reset(position), position)
  await p.waitForFunction(() => arenaTest.game.revision === arenaTest.view.director.revision)
}
async function leave() {
  await p.click('#home')
  await p.click('#leave')
  await p.waitForSelector('#twoPlayers')
  assert(await p.evaluate(() => !window.arenaTest && document.querySelector('#thinking').hidden))
}
async function begin(level, side) {
  await p.click('#vsComputer')
  await p.click('#level' + level)
  await p.click(side === 'Amber' ? '#orange' : '#blue')
  await p.click('#play')
  await ready()
}
async function performanceSamples() {
  return p.evaluate(async () => {
    const { view, game } = arenaTest
    const gl = document.querySelector('canvas').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const director = view.director
    const actor = director.actors.get(42)
    const spinner = document.querySelector('#thinking')
    const longTasks = []
    const observer = new PerformanceObserver((list) => longTasks.push(...list.getEntries()))
    observer.observe({ type: 'longtask' })
    const samples = []
    const frame = () =>
      new Promise((resolve) => view.scene.onAfterRenderObservable.addOnce(() => resolve()))
    for (const busy of [false, true, false, true, false, true, false, true, false, true]) {
      // The identical 24-piece position at the same quality, with and without
      // actual Expert work. No worker interception or synthetic delays.
      game.computer = busy ? 'Cyan' : null
      game.reset()
      await frame()
      if (busy === spinner.hidden) throw Error('Unexpected thinking state')
      const start = performance.now()
      const ring = director.ringSeconds
      let last = start
      const gaps = [],
        poses = []
      while (busy ? !spinner.hidden : performance.now() - start < 550) {
        await frame()
        if (game.action) break
        const now = performance.now()
        gaps.push(now - last)
        last = now
        poses.push(actor.body.skeleton.bones[0].position.y)
      }
      samples.push({
        busy,
        start,
        end: last,
        frames: gaps.length,
        duration: last - start,
        fps: (1000 * gaps.length) / (last - start),
        maxGap: Math.max(...gaps),
        ringSeconds: (director.ringSeconds - ring + 40) % 40,
        hipRange: Math.max(...poses) - Math.min(...poses),
      })
      if (busy) {
        while (game.position.turn === 1) await frame()
        if (!spinner.hidden || game.position.side !== 'Amber')
          throw Error('Missing automatic handoff')
      }
    }
    observer.disconnect()
    return {
      gpu: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      quality: view.quality,
      samples,
      longTasks: longTasks
        .filter((task) =>
          samples.some((s) => s.busy && task.startTime >= s.start && task.startTime <= s.end),
        )
        .map((t) => t.duration),
    }
  })
}

// Drive the human side by real pointer events. Compare every rendered
// action (including the worker's choices) with a replay in Node.
async function fullMatch(side, level) {
  await begin(level, side)
  await handoff()
  await p.click('#settings')
  await p.selectOption('#speed', 'reduced')
  await p.click('#done')
  await p.evaluate(() => {
    const { game, view } = arenaTest
    const moves = (arenaTest.moves = [])
    const log = (a) => moves.push([a.from, a.to, a.victim, a.burn, a.promote])
    if (game.last) log(game.last)
    let previous
    view.scene.onAfterRenderObservable.add(() => {
      if (game.action && previous !== game.action) {
        log(game.action)
        previous = game.action
      }
    })
  })
  let seed = 723
  let p0
  for (;;) {
    await handoff()
    p0 = await p.evaluate(() => arenaTest.game.position)
    if (p0.result) break
    assert(p0.turn < 140 && p0.side !== side)
    const choices = [...turns(p0)]
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    // One player prefers captures, the other explores every legal option.
    if (level === 1)
      choices.sort((a, b) => b.captures + Number(b.promote) - (a.captures + Number(a.promote)))
    const { path } = choices[level === 1 ? 0 : seed % choices.length]
    await click(path[0])
    await stage('SELECTED')
    for (const [i, dest] of path.slice(1).entries()) {
      await click(dest)
      await p.waitForFunction(
        ([turn, to, chain]) => {
          const { game } = arenaTest
          return chain ? !game.action && game.position.chain === to : game.position.turn !== turn
        },
        [p0.turn, dest, i + 2 < path.length],
      )
    }
  }
  const actions = await p.evaluate(() => arenaTest.moves)
  let check = opening()
  const transcript = []
  for (const [from, to, victim, burn, promote] of actions) {
    const step = plan(check, from, to)
    assert(step)
    assert.deepEqual([step.victim, step.burn, step.promote], [victim, burn, promote])
    transcript.push([check.side, coordinate(from), coordinate(to), victim, burn, promote])
    check = step.next
  }
  assert.deepEqual(check, p0)
  assert.equal(await p.innerText('#title'), he.winner[p0.result.winner])
  await shot('result-' + side)
  report.matches.push({ computer: side, level, turns: p0.turn - 1, result: p0.result, transcript })
  pass(
    side +
      ' level ' +
      level +
      ', ' +
      actions.length +
      ' actions, ' +
      p0.result.winner +
      ' ' +
      p0.result.reason,
  )
  await p.click('#leave')
  await p.waitForSelector('#twoPlayers')
}

try {
  const viewport = (width, height) => p.setViewportSize({ width, height })
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [768, 1024],
    [1366, 768],
    [1920, 1080],
  ]) {
    await viewport(w, h)
    for (const mode of ['modes', 'setup']) {
      await p.mouse.move(2, 2)
      await p.waitForTimeout(300)
      assert(
        await p.evaluate(() => {
          const menu = document.querySelector('#menu')
          return (
            menu.scrollHeight <= innerHeight + 1 &&
            menu.scrollWidth <= innerWidth &&
            [...menu.querySelectorAll('button')].every(
              (b) => !b.clientWidth || b.scrollWidth <= b.clientWidth + 2,
            )
          )
        }),
        mode + ' ' + w,
      )
      if (w === 390 || w === 1920) await shot(mode + (w === 390 ? '-phone' : ''))
      if (mode === 'modes') await p.click('#vsComputer')
      else await p.click('#back')
    }
  }
  await p.click('#vsComputer')
  assert.equal(await p.getAttribute('#orange', 'aria-pressed'), 'true')
  assert.equal(await p.getAttribute('#level1', 'aria-pressed'), 'true')
  for (let i = 1; i <= 5; i++) {
    await p.click('#level' + i)
    assert.equal(await p.locator('#levels [aria-pressed=true]').count(), 1)
    assert.equal(await p.getAttribute('#level' + i, 'aria-pressed'), 'true')
    assert((await p.innerText('#level' + i)).includes(he.levels[i - 1]))
  }
  assert(
    await p.evaluate(
      () =>
        !window.arenaTest &&
        document.querySelector('#match').hidden &&
        !performance
          .getEntriesByType('resource')
          .some((r) => /guard.bin|session-.*js|impact.mp3|arena\//.test(r.name)),
    ),
  )
  pass(
    'RTL menu and setup at six sizes, back, five exclusive levels, default 1 and Orange, lazy game',
  )
  await p.click('#blue')
  await p.mouse.move(0, 0)
  await shot('expert')
  await p.click('#play')
  await ready()
  await p.waitForSelector('#thinking:visible')
  assert.equal(await p.innerText('#thinking'), he.thinking)
  await shot('thinking')
  await stage('MOVE_ANIMATION')
  assert(await p.isHidden('#thinking'))
  await shot('opening')
  await handoff()
  assert.equal(await p.innerText('#who'), he.who.Amber)
  pass('Cyan Expert moves first, spinner is gone before playback')
  report.render = await performanceSamples()
  for (const s of report.render.samples) {
    assert(s.frames > 4 && s.hipRange > 0 && s.ringSeconds > 0)
  }
  console.log(report.render)
  pass('Baseline and worker samples include moving skeletons and ring clocks')
  await viewport(1440, 900)
  await p.click('#settings')
  await p.selectOption('#combatStyle', 'hammers')
  await p.selectOption('#speed', 'fast')
  await p.selectOption('#quality', 'balanced')
  await p.click('#done')
  await p.click('#restart')
  await p.click('#confirm')
  await p.waitForSelector('#thinking:visible')
  await click(42)
  await p.keyboard.press('Enter')
  await p.keyboard.press('Escape')
  assert(await p.evaluate(() => !arenaTest.game.selected && !arenaTest.game.action))
  await p.click('#rotate')
  assert.equal(await p.getAttribute('#rotate', 'aria-pressed'), 'true')
  await p.click('#restart')
  await p.click('#confirm')
  await handoff()
  assert.deepEqual(
    await p.evaluate(() => {
      const { config, view, game } = arenaTest
      return [config, game.speed, view.director.combatStyle, view.quality, game.position.turn]
    }),
    [{ level: 5, side: 'Cyan' }, 'fast', 'hammers', 'balanced', 2],
  )
  pass(
    'Human pointer and keyboard blocked, rotation available, restart keeps side, level, speed, style and quality',
  )
  await p.click('#settings')
  await p.selectOption('#combatStyle', 'fists')
  await p.selectOption('#speed', 'cinematic')
  await p.click('#done')
  await load(beforeCrown())
  await click(21)
  await click(28)
  await stage('BURN_ANIMATION')
  await p.waitForSelector('#thinking:visible')
  const first = await freeze(p, 'CAPTURE_ANIMATION', 0.62)
  assert(first.sparks > 0 && (await p.isHidden('#thinking')))
  await shot('capture')
  await resume(p)
  await p.waitForFunction(() => arenaTest.game.action?.from === 19)
  const second = await freeze(p, 'CAPTURE_ANIMATION', 0.62)
  assert(second.sparks > 0 && (await p.isHidden('#thinking')))
  await shot('second')
  await resume(p)
  await stage('PROMOTION_ANIMATION')
  assert(await p.isHidden('#thinking'))
  await handoff()
  assert(
    await p.evaluate(
      () =>
        arenaTest.game.position.board[5].king &&
        arenaTest.view.director.actors.get(arenaTest.game.position.board[5].id).crown.isEnabled(),
    ),
  )
  await shot('queen')
  pass('Midgame F4 × D6 × F8, two cinematic punches, sparks, single final promotion')
  await p.click('#home')
  await shot('confirmation')
  await p.click('#cancel')
  assert.equal(await p.evaluate(() => arenaTest.game.position.turn), 16)
  await load(opening())
  await p.waitForSelector('#thinking:visible')
  await leave()
  await p.click('#twoPlayers')
  await ready()
  await p.waitForTimeout(650)
  assert.deepEqual(await p.evaluate(() => arenaTest.game.position), opening())
  assert.equal(await p.locator('#home svg').count(), 1)
  await shot('local')
  await leave()
  pass(
    'Decline and confirm abandonment, dispose during search, clean local opening without late moves',
  )
  await viewport(1280, 720)
  await begin(5, 'Amber')
  await click(42)
  await click(35)
  await p.waitForSelector('#thinking:visible')
  assert(
    await p.evaluate(() => {
      const nav = document.getElementById('toolbar').getBoundingClientRect()
      const turn = document.getElementById('turn').getBoundingClientRect()
      return nav.right < turn.left && document.body.dataset.side === 'Amber'
    }),
  )
  await shot('thinking-amber')
  await handoff()
  await leave()
  pass('Amber indicator clears the Hebrew toolbar at 1280 × 720')
  await viewport(1440, 900)
  await begin(4, 'Amber')
  await p.click('#settings')
  await p.selectOption('#combatStyle', 'hammers')
  await p.click('#done')
  await load(scenarios['amber-chain']())
  await stage('CAPTURE_ANIMATION')
  await handoff()
  assert.equal(await p.evaluate(() => arenaTest.game.last.to), 30)
  assert.equal(await p.evaluate(() => arenaTest.view.director.damage.counts.impacts), 1)
  await p.click('#settings')
  await p.selectOption('#combatStyle', 'fists')
  await p.click('#done')
  await leave()
  pass('Orange plays C5 × E3 × G5 with a backward second jump and one hammer impact mark')
  await fullMatch('Amber', 1)
  await fullMatch('Cyan', 3)
} finally {
  await close()
}

const production = await launch(true, false, true)
try {
  const page = production.page
  await page.click('#vsComputer')
  await page.click('#blue')
  await page.click('#level5')
  await page.click('#play')
  await page.waitForSelector('#thinking:visible')
  await page.waitForFunction(
    (text) => document.querySelector('#who').textContent === text,
    he.who.Amber,
  )
  assert.equal(await page.evaluate(() => !!window.arenaTest), false)
  pass('Production worker opens as Cyan without validation hooks')
  await page.click('#home')
  await page.click('#leave')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'twoPlayers')
  await page.keyboard.press('Enter')
  await page.waitForFunction(
    (local) => document.querySelector('#loading').hidden && document.querySelector('#local').textContent === local,
    he.local,
  )
  pass('Keyboard focus returns to mode selection after abandoning a match')
} finally {
  await production.close()
}
await writeFile(dir + 'browser.json', JSON.stringify(report, null, 2) + '\n')
