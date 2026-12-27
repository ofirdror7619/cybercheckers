import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { freeze, launch, resume } from './harness.mjs'
import { coordinate, opponent } from '../src/game/rules.ts'
import { he } from '../src/i18n/he-IL.ts'
import { scenarios } from './scenarios.ts'

const { page, browser, close } = await launch()
const names = Array.from({ length: 64 }, (_, i) => coordinate(i))
const sq = (name) => names.indexOf(name)
const log = []
let expected, side, current, points
const shot = (name) => page.screenshot({ path: 'evidence/' + name + '.png' })
const click = (name) => page.mouse.click(...points[sq(name)])
const settled = (phase) =>
  page.waitForFunction((phase) => {
    const { game, view } = window.arenaTest
    return game.phase === phase && view.director.revision === game.revision
  }, phase)

// Check actual actor placement, including absence of captured bodies, crowns and bases.
// The expected board below is edited from explicit examples, without calling plan or legal.
async function inspect(selected = null, jumps = [], steps = []) {
  const frame = await page.evaluate(() => {
    const { game, view } = arenaTest
    const p = game.position
    const actors = view.director.actors
    const square = (mesh) => mesh.position.x + 3.5 + (3.5 - mesh.position.z) * 8
    const markers = (kind) => (view.markers.get(kind) ?? []).filter((m) => m.isEnabled()).map(square)
    const visible = []
    const bases = {}
    for (const [id, w] of actors) {
      const i = w.body.metadata.square
      if (!w.body.isEnabled()) {
        if (w.crown.isEnabled() || w.plinth.isEnabled()) throw Error('Orphan actor ' + id)
        continue
      }
      if (
        !w.plinth.isEnabled() ||
        square(w.body) !== i ||
        square(w.plinth) !== i ||
        p.board[i]?.id !== id ||
        p.board[i].king !== w.crown.isEnabled()
      )
        throw Error('Actor and board disagree on ' + i)
      visible.push(id)
      bases[i] = w.plinth.material.name
    }
    return {
      board: p.board,
      side: p.side,
      turn: p.turn,
      chain: p.chain,
      selected: game.selected,
      jumps: markers('jump'),
      steps: markers('step'),
      visible: visible.length,
      bases,
      message: document.querySelector('#message').innerText,
    }
  })
  assert.deepEqual(frame.board, expected)
  assert.equal(frame.visible, expected.filter(Boolean).length)
  assert.equal(frame.side, side)
  assert.equal(frame.turn, side === current.start ? 1 : 2)
  assert.equal(frame.selected, selected ? sq(selected) : null)
  assert.deepEqual(frame.jumps.map(coordinate).sort(), [...jumps].sort())
  assert.deepEqual(frame.steps.map(coordinate).sort(), [...steps].sort())
  if (selected) assert.equal(frame.bases[sq(selected)], 'selected base')
  if (frame.chain !== null) {
    assert.equal(frame.chain, sq(selected))
    assert.equal(frame.message, he.continueJump('\u2066' + selected + '\u2069'))
    for (const [i, base] of Object.entries(frame.bases))
      if (Number(i) !== frame.chain) assert.equal(base, 'idle base')
  }
  current.frames.push({
    side,
    selected,
    jumps,
    steps,
    pieces: expected.flatMap((p, i) => (p ? [p.side + ' ' + names[i] + (p.king ? ' king' : '')] : [])),
  })
  return frame
}

async function load(name) {
  console.log('Checking', name)
  const p = scenarios[name]()
  expected = p.board.slice()
  side = p.side
  current = { name, start: side, frames: [], animation: [] }
  log.push(current)
  await page.goto(new URL('?scenario=' + name, page.url()).href)
  await page.click('#twoPlayers')
  await page.waitForFunction(() => window.arenaTest && document.querySelector('#loading').hidden)
  await settled('READY')
  // Catch transient crowns or promotion animations that disappear before the board settles.
  await page.evaluate(() => {
    const { game, view } = arenaTest
    const trace = (arenaTest.crowns = { frames: 0, visible: 0, animation: 0 })
    view.scene.onAfterRenderObservable.add(() => {
      const action = game.action
      if (!action) return
      const mover = game.position.board[action.from]
      if (mover.king) return
      trace.frames++
      if (view.director.actors.get(mover.id).crown.isEnabled()) trace.visible++
      if (game.promoting) trace.animation++
    })
  })
  points = await page.evaluate(() => Array.from({ length: 64 }, (_, i) => arenaTest.view.project(i)))
  return inspect()
}

async function select(name, jumps, steps) {
  await click(name)
  await settled('SELECTED')
  return inspect(name, jumps, steps)
}

async function play(from, to, { victim, again, crown, burn, impact } = {}) {
  const regular = !expected[sq(from)].king
  await click(to)
  const i = sq(to)
  expected[i] = { ...expected[sq(from)], king: !!crown || expected[sq(from)].king }
  expected[sq(from)] = null
  if (victim) expected[sq(victim)] = null
  if (burn) expected[sq(burn)] = null
  if (impact || crown || burn) {
    const phase = impact ? 'CAPTURE_ANIMATION' : burn ? 'BURN_ANIMATION' : 'PROMOTION_ANIMATION'
    const sample = await freeze(page, phase, impact ? 0.625 : 0.5)
    assert.equal(sample.side, side)
    assert(sample.locked)
    if (impact) assert(sample.dist < 0.36 && sample.sparks > 0)
    if (burn) assert(sample.flame > 0)
    if (crown) {
      assert(sample.crown && sample.height > 1 && sample.height < 1.15)
      assert(sample.hammer > 1 && sample.hammer < 1.25)
      assert.equal(await page.innerText('#who'), he.who[side])
      await click('A7')
      assert.equal(await page.evaluate(() => arenaTest.game.phase), phase)
    }
    current.animation.push({ phase, ...sample })
    await shot(impact || current.name + '-animation')
    await resume(page)
  }
  if (!again) side = opponent(side)
  await settled(again ? 'CHAIN_CAPTURE' : 'READY')
  if (regular) {
    const trace = await page.evaluate(() => {
      const counters = arenaTest.crowns
      const sample = { ...counters }
      counters.frames = counters.visible = counters.animation = 0
      return sample
    })
    assert(trace.frames > 0)
    assert.equal(trace.visible, trace.animation)
    assert.equal(trace.visible > 0, !!crown)
    current.crowns ??= []
    current.crowns.push({ from, to, ...trace })
  }
  const action = await page.evaluate(() => {
    const { victim, promote, burn } = arenaTest.game.last
    return { victim, promote, burn }
  })
  assert.deepEqual(action, {
    victim: victim ? sq(victim) : null,
    promote: !!crown,
    burn: burn ? sq(burn) : null,
  })
  return inspect(again ? to : null, again ?? [])
}

try {
  await page.setViewportSize({ width: 1440, height: 900 })
  const start = await load('amber-chain')
  assert.equal(start.bases[sq('C5')], 'playable base')
  assert.equal(start.bases[sq('A7')], 'playable base')
  await select('C5', ['E3'], ['B4'])
  await shot('amber-start')
  await play('C5', 'E3', { victim: 'D4', again: ['G5'] })
  await click('A7')
  await page.keyboard.press('Escape')
  await click('D2')
  await inspect('E3', ['G5'])
  await shot('amber-backward')
  await play('E3', 'G5', { victim: 'F4' })
  await shot('amber-finish')

  await load('forward-chain')
  await select('A7', ['C5'])
  await play('A7', 'C5', { victim: 'B6', again: ['E3'] })
  await play('C5', 'E3', { victim: 'D4' })
  await load('triple-chain')
  await select('A5', ['C3'])
  await play('A5', 'C3', { victim: 'B4', again: ['E5'] })
  await play('C3', 'E5', { victim: 'D4', again: ['G3'] })
  await play('E5', 'G3', { victim: 'F4' })

  for (const length of [1, 2, 3]) {
    await load('free-path')
    await select('C3', ['A5', 'E5'])
    if (length === 1) {
      await shot('free-start')
      await play('C3', 'A5', { victim: 'B4' })
      await shot('free-short')
    } else {
      await play('C3', 'E5', { victim: 'D4', again: ['G3', 'G7'] })
      if (length === 2) {
        await shot('free-branch')
        await play('E5', 'G7', { victim: 'F6' })
      } else {
        await play('E5', 'G3', { victim: 'F4', again: ['E1'] })
        await play('G3', 'E1', { victim: 'F2' })
      }
    }
  }

  assert.notEqual((await load('backward-only')).message, he.warning)
  await select('C3', [], ['B4', 'D4'])
  await click('E1')
  await inspect('C3', [], ['B4', 'D4'])
  await play('C3', 'B4')
  await shot('no-burn')

  for (const to of ['H8', 'A1']) {
    await load('king-travel')
    await select(
      'D4',
      [],
      ['A1', 'A7', 'B2', 'B6', 'C3', 'C5', 'E3', 'E5', 'F2', 'F6', 'G1', 'G7', 'H8'],
    )
    if (to === 'H8') await shot('king-travel')
    await play('D4', to)
  }
  await load('king-blocked')
  await select('D4', [], ['A1', 'B2', 'C3', 'C5', 'E3', 'E5'])
  await shot('king-blocked')
  await load('king-capture')
  await select('A1', ['E5'], ['B2', 'C3'])
  for (const illegal of ['F6', 'G7', 'H8']) await click(illegal)
  await inspect('A1', ['E5'], ['B2', 'C3'])
  await shot('king-landing')
  await play('A1', 'E5', { victim: 'D4', impact: 'king-impact' })
  await shot('king-captured')

  await load('king-chain')
  await select('A1', ['E5'], ['B2', 'C3'])
  await play('A1', 'E5', { victim: 'D4', again: ['H2'] })
  await shot('king-follow')
  await play('E5', 'H2', { victim: 'G3', impact: 'king-backward-impact' })

  for (const capture of [true, false]) {
    assert.equal((await load('king-burn')).message, he.warning)
    await select('F6', ['B2'], ['E7', 'D8', 'G7', 'H8', 'E5', 'D4', 'G5', 'H4'])
    if (capture) await play('F6', 'B2', { victim: 'C3' })
    else {
      await play('F6', 'H8', { burn: 'H8' })
      await shot('king-burned')
    }
  }

  await load('leave-row')
  await select('D6', ['F8'], ['C7'])
  await play('D6', 'F8', { victim: 'E7', again: ['H6'] })
  await click('B4')
  await inspect('F8', ['H6'])
  await shot('back-row')
  await play('F8', 'H6', { victim: 'G7' })
  await shot('left-row')

  await load('return-row')
  await select('B6', ['D8'], ['A7'])
  await play('B6', 'D8', { victim: 'C7', again: ['F6'] })
  await play('D8', 'F6', { victim: 'E7', again: ['H8'] })
  await click('C3') // D4 would be within king range only.
  await inspect('F6', ['H8'])
  await shot('return-row-before')
  await play('F6', 'H8', { victim: 'G7', crown: true })
  await shot('return-row-after')

  await load('walk-crown')
  await select('C7', [], ['B8', 'D8'])
  await play('C7', 'B8', { crown: true })
  await load('jump-crown')
  await select('D6', ['F8'], ['C7'])
  await play('D6', 'F8', { victim: 'E7', crown: true })
  await load('chain-crown')
  await select('B4', ['D6'], ['A5'])
  await play('B4', 'D6', { victim: 'C5', again: ['F8'] })
  await play('D6', 'F8', { victim: 'E7', crown: true })
  await shot('chain-crowned')
  assert.deepEqual(new Set(log.map((r) => r.name)), new Set(Object.keys(scenarios)))
  console.log('PASS', log.length, 'runs across', Object.keys(scenarios).length, 'custom positions')
  await writeFile(
    'evidence/custom.json',
    JSON.stringify({ chrome: browser.version(), log }, null, 2) + '\n',
  )
} finally {
  await close()
}
