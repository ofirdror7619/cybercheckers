import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dark, legal, opening, plan, turnStart, type Piece, type Side } from '../src/game/rules.ts'
import { Match } from '../src/game/match.ts'

function position(cyan: number[], amber: number[], kings: number[] = [], side: Side = 'Cyan') {
  const board: (Piece | null)[] = Array(64).fill(null)
  for (const id of [...cyan, ...amber]) {
    assert(dark(id) && !board[id])
    board[id] = { id, side: cyan.includes(id) ? 'Cyan' : 'Amber', king: kings.includes(id) }
  }
  return turnStart(board, side)
}

test('opening, edges, occupied, out of turn and turn transition', () => {
  const start = opening()
  for (const s of ['Cyan', 'Amber']) assert.equal(start.board.filter((p) => p?.side === s).length, 12)
  assert.equal(start.board.flatMap((_, i) => legal(start, i)).length, 7)
  for (const [x, y] of [
    [40, 31],
    [49, 42],
    [17, 26],
    [40, 32],
    [40, 49],
    [1, 8],
    [40, -1],
    [42, 28],
  ]) {
    assert.equal(plan(start, x, y), null)
  }
  const step = plan(start, 40, 33)!
  assert.equal(step.burn, null)
  assert.equal(step.next.side, 'Amber')
  assert.equal(step.next.board[33], start.board[40])
  assert.equal(step.next.board[40], null)
  assert.equal(start.board[33], null)
  assert.deepEqual(
    legal(position([42], [35, 28]), 42).map((m) => m.to),
    [33],
  )
  assert.equal(plan(position([42], [51]), 42, 60), null)
})

test('steps and captures backward as king, single capture eliminates last enemy', () => {
  const p = position([42], [51], [42])
  assert(plan(p, 42, 49))
  const action = plan(p, 42, 60)!
  assert.equal(action.victim, 51)
  assert.equal(action.next.board[51], null)
  assert.deepEqual(action.next.result, { winner: 'Cyan', reason: 'elimination' })
  assert.equal(plan(action.next, 60, 51), null)
})

test('promotion at the end of a single jump or walk works for both factions', () => {
  const next = plan(position([17], [10, 14]), 17, 3)!.next
  assert(next.board[3]?.king)
  assert.equal(next.side, 'Amber')
  assert.equal(next.chain, null)
  assert.equal(plan(position([40], [49], [], 'Amber'), 49, 56)!.next.board[56]?.king, true)
})

test('blocked side loses and draw limit is opt-in', () => {
  assert.deepEqual(position([56, 58], [49], [], 'Amber').result, { winner: 'Cyan', reason: 'blocked' })
  assert.equal(plan(opening(), 42, 33, 1)?.next.result?.winner, 'Draw')
  assert.equal(plan(opening(), 42, 33)?.next.result, null)
})

test('capture snapshot is ordered and only an evasion burns exactly one warrior', () => {
  const p = position([42, 46, 56], [35, 37])
  assert.deepEqual(p.threats, [42, 46])
  for (const [from, to, burn] of [
    [56, 49, 42],
    [46, 39, 39],
    [42, 33, 33],
  ]) {
    const a = plan(p, from, to)!
    assert.equal(a.burn, burn)
    assert.equal(a.next.board[burn], null)
    assert.equal(a.next.board.filter(Boolean).length, 4)
  }
  for (const from of [42, 46]) assert.equal(plan(p, from, 28)?.burn, null)
  assert.equal(plan(position([42], [35]), 42, 33)?.next.result?.winner, 'Amber')
})

test('continue with same attacker, can choose either follow-up, no burn', () => {
  const game = new Match()
  game.reset(position([42, 46], [35, 19, 21]))
  game.choose(42)
  game.choose(28)
  assert.equal(game.phase, 'CAPTURE_ANIMATION')
  game.tick(2000)
  assert.equal(game.phase, 'TURN_RESOLUTION')
  assert(!game.choose(46))
  game.tick(16)
  assert.equal(game.phase, 'CHAIN_CAPTURE')
  assert.equal(game.position.turn, 1)
  assert(!game.choose(46))
  assert(!game.choose(28))
  game.cancel()
  assert.deepEqual(
    game.choices.map((m) => m.to),
    [10, 14],
  )
  assert(game.choose(14))
  game.finish()
  assert.equal(game.position.turn, 2)
  assert.equal(game.position.board[21], null)
  assert.equal(game.last?.burn, null)
})

test('move, burn and resolution lock input and commit once at any speed', () => {
  const p = position([42, 56], [35])
  for (const speed of ['cinematic', 'fast', 'reduced'] as const) {
    const game = new Match()
    game.speed = speed
    game.reset(p)
    game.choose(56)
    game.choose(49)
    for (const phase of ['MOVE_ANIMATION', 'BURN_ANIMATION', 'TURN_RESOLUTION']) {
      assert.equal(game.position, p)
      assert.equal(game.phase, phase)
      assert(!game.choose(35))
      game.tick(3000)
    }
    game.finish()
    assert.deepEqual(game.position, plan(p, 56, 49)!.next)
    assert(game.choose(35))
  }
})

test('restart interrupts every animation without stale commits', () => {
  for (const [to, advance] of [
    [28, 0],
    [33, 0],
    [33, 1],
    [33, 2],
  ]) {
    const game = new Match()
    game.reset(position([42], [35]))
    game.choose(42)
    game.choose(to)
    for (let i = 0; i < advance; i++) game.tick(3000)
    game.reset()
    game.tick(3000)
    game.finish()
    assert.deepEqual(game.position, opening())
  }
})

test('seeded games preserve IDs, material and chain ownership until a result', () => {
  let seed = 137
  for (let match = 0; match < 75; match++) {
    let p = opening()
    for (let i = 0; i < 500 && !p.result; i++) {
      const choices = p.board.flatMap((_, square) => legal(p, square))
      assert(choices.length > 0)
      assert.deepEqual(p.playable, [...new Set(choices.map((m) => m.from))])
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const m = choices[seed % choices.length]
      const a = plan(p, m.from, m.to, 50)!
      const next = a.next
      const mover = p.board[m.from]!
      const onLastRow = mover.side === 'Cyan' ? m.to < 8 : m.to >= 56
      const crowned = !mover.king && next.chain === null && onLastRow && a.burn !== m.to
      assert.equal(a.promote, crowned)
      if (a.burn !== m.to) assert.equal(next.board[m.to]?.king, mover.king || crowned)
      const ids = new Set<number>()
      next.board.forEach((piece, square) => {
        if (!piece) return
        assert(dark(square) && !ids.has(piece.id))
        ids.add(piece.id)
      })
      assert.equal(
        ids.size,
        p.board.filter(Boolean).length - Number(a.burn !== null || a.victim !== null),
      )
      if (m.victim !== null) assert.equal(a.burn, null)
      if (p.chain !== null) assert(m.victim !== null && m.from === p.chain)
      assert.equal(next.turn, p.turn + Number(next.chain === null))
      assert.equal(next.side === p.side, next.chain !== null)
      p = next
    }
    assert(p.result)
    assert.deepEqual(p.playable, [])
  }
})

test('playability includes quiet movers even with captures and is suspended under animation locks', () => {
  const game = new Match()
  assert.deepEqual(game.position.playable, [40, 42, 44, 46])
  const available = () => game.position.board.flatMap((_, i) => (game.canPlay(i) ? [i] : []))
  const p = position([42, 56], [35, 21, 1])
  game.reset(p)
  assert.deepEqual(available(), [42, 56])
  game.choose(42)
  assert.deepEqual(available(), [42, 56])
  game.choose(28)
  assert.deepEqual(available(), [])
  game.finish()
  assert.deepEqual(available(), [28])
  assert.equal(game.selected, 28)
  game.choose(14)
  game.finish()
  assert.deepEqual(available(), [1])
  game.reset(p)
  game.choose(56)
  game.choose(49)
  assert.deepEqual(available(), [])
  game.tick(800)
  assert.equal(game.phase, 'BURN_ANIMATION')
  assert.deepEqual(available(), [])
  game.tick(2000)
  assert.deepEqual(available(), [])
  game.finish()
  assert.deepEqual(available(), [1, 21, 35])
  game.reset()
  assert.deepEqual(available(), [40, 42, 44, 46])
})

test('a promoted king can play backward and a terminal position has no indicators', () => {
  const game = new Match()
  game.reset(position([17], [10, 14]))
  game.choose(17)
  game.choose(3)
  game.finish()
  assert(game.position.board[3]?.king)
  assert(!game.canPlay(3))
  game.choose(14)
  game.choose(23)
  game.finish()
  assert(game.canPlay(3))
  assert(game.choose(3))
  assert(game.choose(10))
  game.finish()
  game.reset(position([42], [35]))
  game.choose(42)
  game.choose(33)
  game.finish()
  assert.equal(game.phase, 'GAME_OVER')
  assert.deepEqual(game.position.playable, [])
})
