import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { launch } from './harness.mjs'
import { coordinate, legal, opening, plan } from '../src/game/rules.ts'
import { he } from '../src/i18n/he-IL.ts'

const { page, close } = await launch()
const log = []
try {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.click('#settings')
  await page.selectOption('#speed', 'reduced')
  await page.click('#done')
  const points = await page.evaluate(() => {
    const { game, view } = arenaTest
    const check = (arenaTest.check = { lockedFrames: 0, errors: [], phases: {} })
    // Observe the actual rendered assignments, including the one-frame resolution phase.
    view.scene.onAfterRenderObservable.add(() => {
      const phase = game.phase
      check.phases[phase] = (check.phases[phase] ?? 0) + 1
      if (!game.locked) return
      check.lockedFrames++
      for (const actor of view.director.actors.values()) {
        if (!actor.plinth.isEnabled()) continue
        if (actor.plinth.material !== view.director.idleBase && !check.errors.length) {
          check.errors.push([phase, actor.body.metadata.square])
        }
      }
    })
    return Array.from({ length: 64 }, (_, i) => view.project(i))
  })

  async function verify(position, selected = position.chain) {
    const expected = position.board.flatMap((p, i) =>
      !p
        ? []
        : [
            [
              i,
              p.id,
              p.king,
              i === selected
                ? 'selected base'
                : legal(position, i).length
                  ? 'playable base'
                  : 'idle base',
            ],
          ],
    )
    const current = await page.evaluate(() => {
      const { game, view } = arenaTest
      const actors = view.director.actors
      return {
        turn: game.position.turn,
        side: game.position.side,
        selected: game.selected,
        result: game.position.result,
        pieces: game.position.board.flatMap((piece, i) => {
          if (!piece) return []
          const w = actors.get(piece.id)
          if (!w.body.isEnabled() || !w.plinth.isEnabled() || w.body.metadata.square !== i)
            throw Error('Missing actor on ' + i)
          return [[i, piece.id, w.crown.isEnabled(), w.plinth.material.name]]
        }),
        visible: [...actors.values()].filter((w) => w.plinth.isEnabled()).length,
      }
    })
    assert.deepEqual(current, {
      turn: position.turn,
      side: position.side,
      selected,
      result: position.result,
      pieces: expected,
      visible: expected.length,
    })
  }

  // Only pointer clicks drive the two games. The Node rules module supplies reproducible moves
  // and an independent expected position. Never set a board or advance the browser's clock here.
  for (const [initialSeed, winner, reason] of [
    [18, 'Cyan', 'elimination'],
    [13, 'Amber', 'blocked'],
  ]) {
    let seed = initialSeed
    let position = opening()
    const moves = []
    const totals = { jumps: 0, chains: 0, promotions: 0, burns: 0, kingActions: 0 }
    await page.waitForFunction(
      () =>
        arenaTest.game.phase === 'READY' &&
        arenaTest.view.director.revision === arenaTest.game.revision,
    )
    await verify(position)
    while (!position.result) {
      assert(moves.length < 110)
      const options = position.board.flatMap((_, i) => legal(position, i))
      const jumps = options.filter((m) => m.victim !== null)
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const allowed = jumps.length && seed % 7 > 0 ? jumps : options
      const { from, to } = allowed[seed % allowed.length]
      const action = plan(position, from, to)
      if (position.chain === null) {
        await page.mouse.click(...points[from])
        await page.waitForFunction(
          (i) =>
            arenaTest.game.selected === i &&
            arenaTest.view.director.revision === arenaTest.game.revision,
          from,
        )
        await verify(position, from)
      } else totals.chains++
      if (position.board[from].king) totals.kingActions++
      if (action.victim !== null) totals.jumps++
      if (action.promote) totals.promotions++
      if (action.burn !== null) totals.burns++
      moves.push(coordinate(from) + (action.victim === null ? '-' : 'x') + coordinate(to))
      await page.mouse.click(...points[to])
      await page.waitForFunction(
        ([turn, chain]) => {
          const { game, view } = arenaTest
          return (
            !game.action &&
            game.position.turn === turn &&
            game.position.chain === chain &&
            view.director.revision === game.revision
          )
        },
        [action.next.turn, action.next.chain],
      )
      position = action.next
      await verify(position)
    }
    assert.deepEqual(position.result, { winner, reason })
    assert.equal(await page.innerText('#title'), he.winner[position.result.winner])
    assert((await page.innerText('#content')).includes(he.reason[position.result.reason]))
    assert(Object.values(totals).every((value) => value > 0))
    const name = 'victory-' + position.result.reason
    await page.screenshot({ path: 'evidence/' + name + '.png' })
    log.push({ seed: initialSeed, result: position.result, actions: moves.length, totals, moves })
    console.log('PASS', position.result, moves.length, totals)
    await page.click('#confirm')
  }
  const check = await page.evaluate(() => arenaTest.check)
  assert.deepEqual(check.errors, [])
  assert(check.lockedFrames > 0)
  for (const phase of [
    'READY',
    'SELECTED',
    'MOVE_ANIMATION',
    'CAPTURE_ANIMATION',
    'BURN_ANIMATION',
    'PROMOTION_ANIMATION',
    'CHAIN_CAPTURE',
    'TURN_RESOLUTION',
    'GAME_OVER',
  ])
    assert(check.phases[phase] > 0)
  console.log(check)
  await writeFile('evidence/matches.json', JSON.stringify({ games: log, check }, null, 2) + '\n')
} finally {
  await close()
}
