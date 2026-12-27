import assert from 'node:assert/strict'
import { test } from 'node:test'
import { search } from '../src/ai/search.ts'
import { evaluate, weights, win } from '../src/ai/evaluation.ts'
import { defaultRules, type GameRules } from '../src/game/config.ts'
import { Match } from '../src/game/match.ts'
import { coordinate, legal, opening, plan, turnStart, type Position } from '../src/game/rules.ts'
import { turns } from '../src/game/turns.ts'
import { readRules, saveRules } from '../src/rule-preferences.ts'
import { boardAt, scenarios } from './scenarios.ts'

const sq = (s: string) => 'ABCDEFGH'.indexOf(s[0]) + 8 * (8 - Number(s[1]))
const options = (p: Position, s: string) =>
  legal(p, sq(s))
    .map((m) => coordinate(m.to))
    .sort()
function step(p: Position, from: string, to: string) {
  const action = plan(p, sq(from), sq(to))
  assert(action, from + ' → ' + to)
  assert.equal(action.next.rules, p.rules)
  return action
}

test('all rules default to on, and caller edits cannot affect a snapshot', () => {
  assert.deepEqual(defaultRules, {
    allowFlyingQueen: true,
    allowLongRangeQueenCombos: true,
    allowBackwardContinuationCapture: true,
  })
  assert.deepEqual(new Match().position, opening(defaultRules))
  const input = { ...defaultRules }
  const game = new Match(input)
  input.allowFlyingQueen = false
  assert(Object.isFrozen(game.position.rules))
  assert.deepEqual(game.position.rules, defaultRules)
  assert.throws(() => Object.assign(game.position.rules, input), TypeError)
  const copy = structuredClone(opening(input))
  game.reset(copy)
  assert(Object.isFrozen(game.position.rules))
  assert.equal(game.position.rules.allowFlyingQueen, false)
  assert(game.choose(42) && game.choose(35))
  game.finish()
  assert.deepEqual(game.position.rules, input)
})

test('older saved preferences enable distant combos and round-trip either choice independently', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const key = 'cybercheckers.rules'
  const legacy = { allowFlyingQueen: false, allowBackwardContinuationCapture: false }
  const storage = new Map([[key, JSON.stringify(legacy)]])
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
  })
  assert.deepEqual(readRules(), { ...legacy, allowLongRangeQueenCombos: true })
  for (const allowLongRangeQueenCombos of [false, true]) {
    const rules = { ...legacy, allowLongRangeQueenCombos }
    saveRules(rules)
    assert.deepEqual(JSON.parse(storage.get(key)!), rules)
    assert.deepEqual(readRules(), rules)
  }
})

for (const [flying, longCombos] of [[true, true], [true, false], [false, true], [false, false]])
  for (const backward of [true, false]) {
    const rules: GameRules = {
      allowFlyingQueen: flying,
      allowLongRangeQueenCombos: longCombos,
      allowBackwardContinuationCapture: backward,
    }
    const name = `flying=${flying}, long combos=${longCombos}, backward=${backward} — `
    const start = (p: Position) => turnStart(p.board, p.side, 1, 0, 0, rules)

    test(name + 'regular movement, first jump and forced continuation in both armies', () => {
      const regular = start(scenarios['backward-only']())
      assert.deepEqual(options(regular, 'C3'), ['B4', 'D4'])
      assert.deepEqual(regular.threats, [])
      assert.equal(step(regular, 'C3', 'D4').burn, null)
      const p = start(scenarios['amber-chain']())
      const next = step(p, 'C5', 'E3').next
      assert.equal(next.chain, backward ? sq('E3') : null)
      assert.equal(next.side, backward ? 'Amber' : 'Cyan')
      assert.deepEqual(options(next, 'E3'), backward ? ['G5'] : [])
      if (backward) {
        assert.deepEqual(next.playable, [sq('E3')])
        assert.equal(step(next, 'E3', 'G5').next.turn, 2)
      }
      const forward = step(start(scenarios['forward-chain']()), 'A7', 'C5').next
      assert.deepEqual(options(forward, 'C5'), ['E3'])
      const branch = step(start(scenarios['free-path']()), 'C3', 'E5').next
      assert.deepEqual(options(branch, 'E5'), backward ? ['G3', 'G7'] : ['G7'])
      assert.equal(step(start(scenarios['free-path']()), 'C3', 'A5').burn, null)
    })

    test(name + 'queen rays, immediate landings and backward captures throughout a chain', () => {
      const travel = start(scenarios['king-travel']())
      assert.deepEqual(
        options(travel, 'D4'),
        flying
          ? ['A1', 'A7', 'B2', 'B6', 'C3', 'C5', 'E3', 'E5', 'F2', 'F6', 'G1', 'G7', 'H8']
          : ['C3', 'C5', 'E3', 'E5'],
      )
      const far = start(scenarios['king-capture']())
      assert.equal(plan(far, sq('A1'), sq('E5'))?.victim, flying ? sq('D4') : undefined)
      assert.equal(plan(far, sq('A1'), sq('F6')), null)
      const adjacent = start(boardAt('Cyan', ['C7'], ['D6', 'F6', 'A7'], ['C7']))
      const back = step(adjacent, 'C7', 'E5')
      assert.equal(back.victim, sq('D6'))
      assert.deepEqual(options(back.next, 'E5'), ['G7'])
      assert.equal(step(back.next, 'E5', 'G7').victim, sq('F6'))
      const queen = start(boardAt('Cyan', ['C3'], ['D4', 'F4'], ['C3']))
      const next = step(queen, 'C3', 'E5').next
      assert.deepEqual(options(next, 'E5'), ['G3'])
      assert.equal(step(next, 'E5', 'G3').next.result?.winner, 'Cyan')
      const longSecond = start(boardAt('Cyan', ['C3'], ['D4', 'G3'], ['C3']))
      assert.equal(step(longSecond, 'C3', 'E5').next.chain, flying && longCombos ? sq('E5') : null)
    })

    test(name + 'burn targets, terminal scores, blockades and optional draws', () => {
      const p = start(scenarios['king-burn']())
      assert.deepEqual(p.threats, flying ? [sq('F6')] : [])
      assert.equal(step(p, 'A3', 'B4').burn, flying ? sq('F6') : null)
      assert.equal(step(p, 'F6', 'G5').burn, flying ? sq('G5') : null)
      const last = step(start(scenarios['king-capture']()), 'A1', 'B2').next
      assert.equal(last.result?.winner, flying ? 'Amber' : undefined)
      assert.equal(evaluate(last) === win, flying)
      const blocked = start(boardAt('Cyan', ['A1'], ['B2', 'C3'], ['A1']))
      assert.deepEqual(blocked.result, { winner: 'Amber', reason: 'blocked' })
      assert.equal(evaluate(blocked), -win)
      const draw = plan(opening(rules), 42, 35, 1)!.next
      assert.equal(draw.result?.winner, 'Draw')
      assert.equal(evaluate(draw), 0)
      const tail = step(start(boardAt('Cyan', ['C3'], ['D4', 'F4'])), 'C3', 'E5').next
      if (backward) assert.equal(step(tail, 'E5', 'G3').next.result?.winner, 'Cyan')
      else assert(tail.result === null && tail.side === 'Amber' && tail.board[sq('F4')])
    })

    test(name + 'deferred promotion uses the final landing under the active rules', () => {
      const entry = step(start(scenarios['leave-row']()), 'D6', 'F8')
      assert.equal(entry.promote, !backward)
      assert.equal(entry.next.board[sq('F8')]?.king, !backward)
      if (backward) {
        const leave = step(entry.next, 'F8', 'H6')
        assert(!leave.promote && !leave.next.board[sq('H6')]?.king)
      } else assert.equal(entry.next.side, 'Amber')
      const first = step(start(scenarios['chain-crown']()), 'B4', 'D6')
      assert(!first.promote)
      assert(step(first.next, 'D6', 'F8').promote)
    })

    test(name + 'all five levels play full legal turns and never cross rule boundaries', () => {
      for (const setup of Object.values(scenarios)) {
        const position = start(setup())
        const paths = [...turns(position)].map((t) => t.path.join(','))
        for (const level of [1, 2, 3, 4, 5] as const) {
          const { path } = search(
            { position, level, drawLimit: 0 },
            { random: () => 0.49, budget: 10 },
          )
          assert(paths.includes(path.join(',')))
          let p = position
          for (let i = 1; i < path.length; i++) {
            assert.equal(p.side, position.side)
            p = step(p, coordinate(path[i - 1]), coordinate(path[i])).next
          }
          assert.equal(p.chain, null)
          assert.equal(p.turn, 2)
        }
      }
      const queen = start(boardAt('Cyan', ['A1'], ['D4'], ['A1']))
      const decision = search({ position: queen, level: 5, drawLimit: 0 }, { budget: 25 })
      assert.deepEqual(decision.path, [sq('A1'), sq(flying ? 'E5' : 'B2')])
      const regular = start(scenarios['amber-chain']())
      const material = search({ position: regular, level: 2, drawLimit: 0 }, { random: () => 0.5 })
      assert.deepEqual(material.path, (backward ? ['C5', 'E3', 'G5'] : ['C5', 'E3']).map(sq))
    })
  }

for (const allowLongRangeQueenCombos of [true, false]) {
  test(`human and Minimax finish the same queen turn with long combos=${allowLongRangeQueenCombos}`, () => {
    const { board } = scenarios['king-chain']()
    const rules = { ...defaultRules, allowLongRangeQueenCombos }
    const position = turnStart(board, 'Cyan', 1, 0, 0, rules)
    const game = new Match()
    game.reset(position)
    assert.deepEqual(position.threats, [sq('A1')])
    assert.equal(step(position, 'A3', 'B4').burn, sq('A1'))
    assert(game.choose(sq('A1')) && game.choose(sq('E5')))
    game.finish()
    assert.equal(game.position.board[sq('D4')], null)
    const path = ['A1', 'E5']
    if (allowLongRangeQueenCombos) {
      assert.equal(game.phase, 'CHAIN_CAPTURE')
      assert.deepEqual(game.choices, [{ from: sq('E5'), to: sq('H2'), victim: sq('G3') }])
      assert(!game.choose(sq('A3')))
      assert(game.choose(sq('H2')))
      game.finish()
      path.push('H2')
    } else {
      assert.equal(game.phase, 'READY')
      assert.equal(game.selected, null)
      assert(!game.choose(sq('H2')))
    }
    assert.equal(game.position.board[sq('G3')] === null, allowLongRangeQueenCombos)
    assert.equal(game.position.side, 'Amber')
    assert.equal(game.position.turn, 2)
    const captures = [...turns(position)].filter((turn) => turn.captures)
    assert.deepEqual(captures.map((turn) => turn.path), [path.map(sq)])
    assert.deepEqual(captures[0].next, game.position)
    const decision = search({ position, level: 3, drawLimit: 0 }, { random: () => 0.5, now: () => 0 })
    assert.deepEqual(decision.path, path.map(sq))
  })
}

test('only distant branches lose mobility and threat value, including after an adjacent jump', () => {
  const { board } = boardAt('Cyan', ['A1'], ['D4', 'F4', 'C7'], ['A1'])
  const afterFirst = (allowLongRangeQueenCombos: boolean) => {
    const rules = { ...defaultRules, allowLongRangeQueenCombos }
    return step(turnStart(board, 'Cyan', 1, 0, 0, rules), 'A1', 'E5').next
  }
  const on = afterFirst(true)
  const off = afterFirst(false)
  assert.deepEqual(options(on, 'E5'), ['B8', 'G3'])
  assert.deepEqual(options(off, 'E5'), ['G3'])
  assert.equal(plan(off, sq('E5'), sq('B8')), null)
  assert.equal(evaluate(on) - evaluate(off), weights.mobility + weights.threat)
  const third = step(on, 'E5', 'G3').next
  assert.deepEqual(options(third, 'G3'), ['B8'])
  assert.equal(step(third, 'G3', 'B8').next.result?.winner, 'Cyan')
  const end = step(off, 'E5', 'G3').next
  assert.equal(end.chain, null)
  assert.equal(end.side, 'Amber')
  assert.equal(end.board[sq('C7')]?.side, 'Amber')
})

test('a flying queen cannot cross a friendly piece or skip a blocked landing during a combo', () => {
  for (const obstacle of ['E5', 'G7']) {
    const start = boardAt('Cyan', ['A1', obstacle], ['C3', 'F6'], ['A1'])
    const end = step(start, 'A1', 'D4').next
    assert.equal(end.side, 'Amber')
    assert.equal(end.chain, null)
    assert.equal(end.board[sq('F6')]?.side, 'Amber')
  }
})

test('evaluation uses the configured range even when the opposing queen is the only queen', () => {
  const p = boardAt('Amber', ['A1'], ['D4'], ['A1'])
  const short = turnStart(p.board, p.side, 1, 0, 0, { ...defaultRules, allowFlyingQueen: false })
  assert(evaluate(short) > evaluate(p))
  assert.equal(evaluate(short, 0, true), evaluate(p, 0, true))
})
