import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/game/match.ts'
import { coordinate, legal, plan, type Position } from '../src/game/rules.ts'
import { boardAt, scenarios } from './scenarios.ts'

const sq = (name: string) => 8 * (8 - Number(name[1])) + 'ABCDEFGH'.indexOf(name[0])
const destinations = (p: Position, from: string) =>
  legal(p, sq(from))
    .map((m) => coordinate(m.to))
    .sort()

function move(p: Position, from: string, to: string, victim?: string) {
  const a = plan(p, sq(from), sq(to))
  assert(a, from + ' to ' + to)
  assert.equal(a.victim, victim ? sq(victim) : null)
  assert.equal(a.next.board[sq(from)], null)
  if (victim) {
    assert.equal(a.next.board[sq(victim)], null)
    assert.equal(a.burn, null)
  }
  if (a.burn !== a.to) assert.equal(a.next.board[a.to]?.id, p.board[a.from]?.id)
  return a
}

test('regular moves one step forward and cannot start backward or jump from a distance', () => {
  const p = boardAt('Cyan', ['C3'], ['D2', 'E5'])
  assert.deepEqual(destinations(p, 'C3'), ['B4', 'D4'])
  for (const to of ['B2', 'D2', 'E1', 'A5', 'F6', 'C4']) assert.equal(plan(p, 42, sq(to)), null)
  assert.deepEqual(p.threats, [])
  assert.equal(move(p, 'C3', 'B4').burn, null)
  const amber = boardAt('Amber', ['D6'], ['C5'])
  assert.deepEqual(destinations(amber, 'C5'), ['B4', 'D4'])
  assert.equal(move(amber, 'C5', 'D4').burn, null)
})

test('an initial backward-only jump cannot rescue a blocked regular warrior or cause a burn', () => {
  const p = scenarios['backward-only']()
  assert.deepEqual(p.threats, [])
  assert.equal(move(p, 'C3', 'D4').burn, null)
  const blocked = boardAt('Cyan', ['C3'], ['B4', 'A5', 'D4', 'E5', 'D2'])
  assert.deepEqual(blocked.playable, [])
  assert.deepEqual(blocked.result, { winner: 'Amber', reason: 'blocked' })
})

test('Amber C5 × E3 × G5 captures D4 forward and F4 backward in one turn', () => {
  assert.deepEqual([26, 35, 44, 37, 30].map(coordinate), ['C5', 'D4', 'E3', 'F4', 'G5'])
  const first = move(scenarios['amber-chain'](), 'C5', 'E3', 'D4')
  assert.equal(first.next.side, 'Amber')
  assert.equal(first.next.turn, 1)
  assert.equal(first.next.chain, 44)
  assert.deepEqual(first.next.playable, [44])
  assert.deepEqual(destinations(first.next, 'E3'), ['G5'])
  assert.deepEqual(destinations(first.next, 'A7'), [])
  const last = move(first.next, 'E3', 'G5', 'F4')
  assert.equal(last.next.side, 'Cyan')
  assert.equal(last.next.turn, 2)
  assert.equal(last.next.chain, null)
  assert.equal(last.next.board[30]?.king, false)
})

test('regular forward then forward and forward then backward then forward', () => {
  const first = move(scenarios['forward-chain'](), 'A7', 'C5', 'B6')
  assert.equal(move(first.next, 'C5', 'E3', 'D4').next.turn, 2)
  const a = move(scenarios['triple-chain'](), 'A5', 'C3', 'B4')
  const b = move(a.next, 'C3', 'E5', 'D4')
  assert.equal(b.next.turn, 1)
  assert.equal(move(b.next, 'E5', 'G3', 'F4').next.side, 'Cyan')
})

test('a chain cannot be ended by switching, cancelling, walking or finishing playback twice', () => {
  const g = new Match()
  g.reset(scenarios['amber-chain']())
  assert(g.choose(26) && g.choose(44))
  g.finish()
  for (const square of ['A7', 'D2', 'E3', 'F4', 'C5']) assert(!g.choose(sq(square)))
  g.cancel()
  g.finish()
  g.tick(5000)
  assert.equal(g.phase, 'CHAIN_CAPTURE')
  assert.equal(g.selected, 44)
  assert.equal(g.position.side, 'Amber')
  assert(g.choose(30))
})

test('one, two and three captures are legal, including a shorter continuation without penalty', () => {
  const p = scenarios['free-path']()
  assert.deepEqual(destinations(p, 'C3'), ['A5', 'E5'])
  assert.equal(move(p, 'C3', 'A5', 'B4').next.turn, 2)
  const branch = move(p, 'C3', 'E5', 'D4').next
  assert.deepEqual(destinations(branch, 'E5'), ['G3', 'G7'])
  assert.equal(move(branch, 'E5', 'G7', 'F6').next.turn, 2)
  const longer = move(branch, 'E5', 'G3', 'F4').next
  assert.deepEqual(destinations(longer, 'G3'), ['E1'])
  assert.equal(move(longer, 'G3', 'E1', 'F2').next.turn, 2)
})

test('king can walk any clear distance in all four directions up to the edges', () => {
  const p = scenarios['king-travel']()
  assert.deepEqual(destinations(p, 'D4'), [
    'A1',
    'A7',
    'B2',
    'B6',
    'C3',
    'C5',
    'E3',
    'E5',
    'F2',
    'F6',
    'G1',
    'G7',
    'H8',
  ])
  for (const to of ['H8', 'G1', 'A7', 'A1']) assert.equal(move(p, 'D4', to).burn, null)
  for (const to of [-1, 64, sq('D8'), sq('H4')]) assert.equal(plan(p, sq('D4'), to), null)
})

test('A1 king can approach D4 but can only capture it by landing on E5', () => {
  const p = scenarios['king-capture']()
  assert.deepEqual(destinations(p, 'A1'), ['B2', 'C3', 'E5'])
  for (const to of ['D4', 'F6', 'G7', 'H8']) assert.equal(plan(p, sq('A1'), sq(to)), null)
  assert.equal(move(p, 'A1', 'E5', 'D4').next.side, 'Amber')
})

test('king stops at a friend, two consecutive enemies, or an enemy at the edge', () => {
  const p = scenarios['king-blocked']()
  assert.deepEqual(destinations(p, 'D4'), ['A1', 'B2', 'C3', 'C5', 'E3', 'E5'])
  for (const to of ['B6', 'A7', 'F6', 'H8', 'F2', 'G1'])
    assert.equal(plan(p, sq('D4'), sq(to)), null)
  const packed = boardAt('Cyan', ['A1'], ['D4', 'E5'], ['A1'])
  assert.deepEqual(destinations(packed, 'A1'), ['B2', 'C3'])
  assert.deepEqual(packed.threats, [])
  const edge = boardAt('Cyan', ['A1'], ['H8'], ['A1'])
  assert.deepEqual(destinations(edge, 'A1'), ['B2', 'C3', 'D4', 'E5', 'F6', 'G7'])
  assert.deepEqual(edge.threats, [])
  const friendlyLanding = boardAt('Cyan', ['A1', 'E5'], ['D4'], ['A1'])
  assert.deepEqual(destinations(friendlyLanding, 'A1'), ['B2', 'C3'])
})

test('king cannot jump two enemies but must take a second jump if the first landing is empty', () => {
  const p = boardAt('Cyan', ['A1'], ['C3', 'G7'], ['A1'])
  assert.equal(plan(p, sq('A1'), sq('H8')), null)
  const mid = move(p, 'A1', 'D4', 'C3').next
  assert.deepEqual(destinations(mid, 'D4'), ['H8'])
  assert.equal(move(mid, 'D4', 'H8', 'G7').next.result?.winner, 'Cyan')
})

test('king changes direction on a distant second jump and cannot switch warriors', () => {
  const mid = move(scenarios['king-chain'](), 'A1', 'E5', 'D4').next
  assert.equal(mid.side, 'Cyan')
  assert.deepEqual(mid.playable, [sq('E5')])
  assert.deepEqual(destinations(mid, 'E5'), ['H2'])
  assert.equal(plan(mid, sq('A3'), sq('B4')), null)
  assert.equal(move(mid, 'E5', 'H2', 'G3').next.turn, 2)
})

test('king can start with a distant backward jump and burns for skipping it', () => {
  const p = scenarios['king-burn']()
  assert.deepEqual(p.threats, [sq('F6')])
  assert.equal(move(p, 'F6', 'B2', 'C3').next.side, 'Amber')
  const walk = move(p, 'F6', 'H8')
  assert.equal(walk.burn, sq('H8'))
  assert.equal(walk.next.board[sq('H8')], null)
  assert.equal(move(p, 'A3', 'B4').burn, sq('F6'))
})

test('Cyan finishes on rank 8 and promotes after a walk, one jump or the final jump', () => {
  const chain = move(scenarios['chain-crown'](), 'B4', 'D6', 'C5')
  assert(!chain.promote && !chain.next.board[chain.to]?.king)
  for (const a of [
    move(scenarios['walk-crown'](), 'C7', 'B8'),
    move(scenarios['jump-crown'](), 'D6', 'F8', 'E7'),
    move(chain.next, 'D6', 'F8', 'E7'),
  ]) {
    assert(a.promote && a.next.board[a.to]?.king)
    assert.equal(a.next.side, 'Amber')
    assert.equal(a.next.turn, 2)
    assert.equal(a.next.chain, null)
  }
})

test('Cyan reaches F8 then finishes on H6 without gaining king range or a crown', () => {
  const first = move(scenarios['leave-row'](), 'D6', 'F8', 'E7')
  assert.equal(first.promote, false)
  assert.equal(first.next.board[first.to]?.king, false)
  assert.equal(first.next.side, 'Cyan')
  assert.equal(first.next.chain, sq('F8'))
  assert.equal(Object.hasOwn(first.next, 'promotionPending'), false)
  assert.deepEqual(destinations(first.next, 'F8'), ['H6'])
  assert.equal(plan(first.next, sq('F8'), sq('B4')), null) // C5 is too far away.
  const last = move(first.next, 'F8', 'H6', 'G7')
  assert.equal(last.promote, false)
  assert.equal(last.next.board[last.to]?.king, false)
  assert.equal(last.next.chain, null)
  assert.equal(last.next.side, 'Amber')
})

test('finishing on H6 yields the same regular warrior with or without an earlier F8 visit', () => {
  const direct = move(boardAt('Cyan', ['F4'], ['C5', 'G5']), 'F4', 'H6', 'G5')
  const start = boardAt('Cyan', ['D6'], ['C5', 'E7', 'G7'])
  const visit = move(start, 'D6', 'F8', 'E7')
  const leave = move(visit.next, 'F8', 'H6', 'G7')
  assert.equal(direct.promote, false)
  assert.equal(leave.promote, false)
  assert.equal(leave.next.board[sq('H6')]?.king, false)
  assert.deepEqual(leave.next, direct.next)
})

test('finishing on H8 yields the same king with or without an earlier D8 visit', () => {
  const direct = move(boardAt('Cyan', ['F6'], ['D4', 'G7']), 'F6', 'H8', 'G7')
  const start = boardAt('Cyan', ['B6'], ['D4', 'C7', 'E7', 'G7'])
  const visit = move(start, 'B6', 'D8', 'C7')
  const leave = move(visit.next, 'D8', 'F6', 'E7')
  const finish = move(leave.next, 'F6', 'H8', 'G7')
  assert.equal(visit.promote, false)
  assert.equal(leave.promote, false)
  assert.equal(direct.promote, true)
  assert.equal(finish.promote, true)
  assert.deepEqual(finish.next, direct.next)
})

test('even an obsolete promotion flag cannot survive a continuation or crown an off-row finish', () => {
  const start = boardAt('Cyan', ['D6'], ['E7', 'G7', 'G5', 'A7'])
  const visit = move(start, 'D6', 'F8', 'E7')
  const legacy = { ...visit.next, promotionPending: true }
  const leave = move(legacy, 'F8', 'H6', 'G7')
  assert.equal(Object.hasOwn(leave.next, 'promotionPending'), false)
  assert.equal(leave.promote, false)
  assert.equal(leave.next.board[sq('H6')]?.king, false)
  const finish = move(leave.next, 'H6', 'F4', 'G5')
  assert.equal(finish.promote, false)
  assert.equal(finish.next.board[sq('F4')]?.king, false)
  assert.equal(finish.next.side, 'Amber')
})

test('Cyan reaches D8, leaves for F6 and promotes only on the final return to H8', () => {
  const first = move(scenarios['return-row'](), 'B6', 'D8', 'C7')
  const second = move(first.next, 'D8', 'F6', 'E7')
  for (const jump of [first, second]) {
    assert.equal(jump.promote, false)
    assert.equal(jump.next.board[jump.to]?.king, false)
    assert.equal(jump.next.chain, jump.to)
    assert.equal(jump.next.side, 'Cyan')
    assert.equal(jump.next.turn, 1)
  }
  assert.deepEqual(destinations(first.next, 'D8'), ['F6'])
  assert.deepEqual(destinations(second.next, 'F6'), ['H8'])
  assert.equal(plan(second.next, sq('F6'), sq('C3')), null) // D4 is too far away.
  const last = move(second.next, 'F6', 'H8', 'G7')
  assert.equal(last.promote, true)
  assert.equal(last.next.board[sq('H8')]?.king, true)
  assert.equal(last.next.board[sq('D4')]?.side, 'Amber')
  assert.equal(last.next.chain, null)
  assert.equal(last.next.side, 'Amber')
  assert.equal(last.next.turn, 2)
})

// Vary only the available jumps in the same Amber position. E5 is a distant target
// from C3 and A1 that must never prolong a regular warrior's capture sequence.
for (const [description, victims, landings, crown] of [
  ['finishes on E1', ['F2'], ['E1'], true],
  ['leaves E1 and finishes on C3', ['F2', 'D2'], ['E1', 'C3'], false],
  ['leaves E1 and returns to rank 1 on A1', ['F2', 'D2', 'B2'], ['E1', 'C3', 'A1'], true],
] as const) {
  test('Amber promotion timing when the warrior ' + description, () => {
    const game = new Match()
    game.reset(boardAt('Amber', [...victims, 'E5'], ['G3']))
    assert(game.choose(sq('G3')))
    for (const [index, landing] of landings.entries()) {
      const final = index === landings.length - 1
      assert(game.choose(sq(landing)))
      assert.equal(game.action?.promote, final && crown)
      game.tick(3000)
      if (final && crown) {
        assert.equal(game.phase, 'PROMOTION_ANIMATION')
        assert.equal(game.position.side, 'Amber')
        assert(game.locked)
        game.tick(3000)
      }
      assert.equal(game.phase, 'TURN_RESOLUTION')
      game.tick(16)
      assert.equal(game.position.board[sq(landing)]?.king, final && crown)
      assert.equal(game.phase, final ? 'READY' : 'CHAIN_CAPTURE')
      assert.equal(game.position.side, final ? 'Cyan' : 'Amber')
      if (!final) assert.deepEqual(destinations(game.position, landing), [landings[index + 1]])
    }
  })
}

test('capture, removal, promotion and handoff are ordered and locked at all speeds', () => {
  for (const speed of ['cinematic', 'fast', 'reduced'] as const) {
    const g = new Match()
    g.speed = speed
    const p = scenarios['jump-crown']()
    g.reset(p)
    assert(g.choose(sq('D6')) && g.choose(sq('F8')))
    assert.equal(g.phase, 'CAPTURE_ANIMATION')
    assert.equal(g.displayBoard, p.board)
    assert(!g.choose(sq('C5')))
    for (const phase of ['PROMOTION_ANIMATION', 'TURN_RESOLUTION']) {
      g.tick(3000)
      assert.equal(g.phase, phase)
      assert.equal(g.position, p)
      assert(g.displayBoard[sq('F8')]?.king)
      assert.equal(g.displayBoard[sq('E7')], null)
      assert(g.locked && !g.choose(sq('C5')))
    }
    g.tick(16)
    assert.equal(g.position.side, 'Amber')
    assert.equal(g.position.turn, 2)
    assert(g.choose(sq('C5')))
  }
})

test('a separate penalty resolves before crowning and restart cancels the crown animation', () => {
  const g = new Match()
  const p = boardAt('Cyan', ['C7', 'A3'], ['B4', 'H6'])
  g.reset(p)
  assert(g.choose(sq('C7')) && g.choose(sq('B8')))
  g.tick(2000)
  assert.equal(g.phase, 'BURN_ANIMATION')
  assert.equal(g.action?.burn, sq('A3'))
  g.tick(2000)
  assert.equal(g.phase, 'PROMOTION_ANIMATION')
  assert.equal(g.displayBoard[sq('A3')], null)
  g.reset(p)
  g.tick(2000)
  assert.equal(g.position, p)
  assert.equal(g.phase, 'READY')
})
