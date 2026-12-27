import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Computer } from '../src/ai/computer.ts'
import { evaluate, win } from '../src/ai/evaluation.ts'
import { search, type Level } from '../src/ai/search.ts'
import { Match } from '../src/game/match.ts'
import { coordinate, opening, plan, turnStart, type Position } from '../src/game/rules.ts'
import { turns } from '../src/game/turns.ts'
import { boardAt, scenarios } from './scenarios.ts'

const path = (squares: number[]) => squares.map(coordinate).join(' ')
const request = (position: Position, level: Level = 3) => ({ position, level, drawLimit: 0 })
const fixed = { random: () => 0.4 }

test('whole-turn expansion includes every branch, short choices and backward continuations', () => {
  const start = scenarios['free-path']()
  const results = [...turns(start)]
  assert.deepEqual(
    results.map((t) => path(t.path)),
    ['C3 A5', 'C3 E5 G7', 'C3 E5 G3 E1'],
  )
  assert.deepEqual(
    results.map((t) => t.captures),
    [1, 2, 3],
  )
  for (const t of results) {
    assert.equal(t.next.chain, null)
    assert.equal(t.next.turn, 2)
    assert.equal(t.next.side, 'Amber')
    assert.equal(t.burn, null)
  }
  assert.equal(path(search(request(start, 2), fixed).path), 'C3 E5 G3 E1')
  const back = scenarios['backward-only']()
  assert([...turns(back)].every((t) => !t.captures && t.burn === null))
  const amber = scenarios['amber-chain']()
  assert.equal(path(search(request(amber, 2), fixed).path), 'C5 E3 G5')
  const middle = plan(amber, 26, 44)!.next
  assert.equal(path(search(request(middle), fixed).path), 'E3 G5')
})

test('all levels return only complete engine turns from the opening and every review board', () => {
  for (const setup of [opening, ...Object.values(scenarios)]) {
    const p = setup()
    const before = structuredClone(p)
    const options = [...turns(p)]
    for (const level of [1, 2, 3, 4, 5] as const) {
      const d = search(request(p, level), { ...fixed, budget: 15 })
      let next = p
      const t = options.find((t) => path(t.path) === path(d.path))
      assert(t)
      for (let i = 1; i < d.path.length; i++) {
        assert.equal(next.side, p.side)
        const action = plan(next, d.path[i - 1], d.path[i])
        assert(action)
        next = action.next
      }
      assert.deepEqual(next, t.next)
      assert.equal(next.chain, null)
    }
    assert.deepEqual(p, before)
  }
})

test('queen rays, immediate landings and changes of direction use the same engine', () => {
  const travel = [...turns(scenarios['king-travel']())]
  assert.equal(travel.length, 13)
  assert(travel.some((t) => path(t.path) === 'D4 H8'))
  assert(travel.some((t) => path(t.path) === 'D4 A1'))
  const chain = scenarios['king-chain']()
  const captures = [...turns(chain)].filter((t) => t.captures)
  assert.deepEqual(
    captures.map((t) => path(t.path)),
    ['A1 E5 H2'],
  )
  assert.equal(path(search(request(chain), fixed).path), 'A1 E5 H2')
  assert(![...turns(scenarios['king-blocked']())].some((t) => t.captures && t.path[0] === 35))
})

test('only the last landing can supply the material value of a queen', () => {
  for (const name of ['jump-crown', 'chain-crown', 'return-row', 'leave-row'] as const) {
    const p = scenarios[name]()
    const best = search(request(p, 2), fixed)
    const t = [...turns(p)].find((t) => path(t.path) === path(best.path))!
    assert(t.captures)
    assert.equal(t.promote, name !== 'leave-row')
    assert.equal(t.next.board[t.path.at(-1)!]?.king, t.promote)
    assert.equal(t.next.quietTurns, 0)
  }
})

test('a skipped capture burns the mover or the first eligible piece before evaluation', () => {
  const p = scenarios['king-burn']()
  const choices = [...turns(p)]
  const capture = choices.find((t) => t.captures)!
  assert.equal(path(capture.path), 'F6 B2')
  for (const t of choices.filter((t) => !t.captures)) {
    assert.equal(coordinate(t.burn!), t.path[0] === 40 ? 'F6' : coordinate(t.path[1]))
    assert.equal(t.next.board[t.burn!], null)
    assert(evaluate(t.next) > evaluate(capture.next))
    assert.equal(t.next.quietTurns, 0)
  }
  assert.deepEqual(search(request(p, 2), fixed).path, capture.path)
})

test('beginner is fallible on a one-jump win and never skips required continuation', () => {
  const p = boardAt('Cyan', ['C3'], ['D4'])
  let burns = 0
  for (let i = 0; i < 300; i++) {
    // Hold the shuffle fixed and sample every third of the ticket bag evenly.
    let shuffle = true
    const random = () => {
      if (!shuffle) return (i + 0.5) / 300
      shuffle = false
      return 0.55
    }
    const d = search(request(p, 1), { random })
    const action = plan(p, d.path[0], d.path[1])!
    if (action.burn !== null) burns++
    assert(action.next.result)
    assert.equal(d.depth, 0)
    assert.equal(
      path(search(request(scenarios['triple-chain'](), 1), { random }).path),
      'A5 C3 E5 G3',
    )
  }
  assert.equal(burns, 100)
})

test('terminal scores distinguish elimination, self-burning, blocking and optional quiet draws', () => {
  const p = boardAt('Cyan', ['C3'], ['D4'])
  const [loss, gain] = [...turns(p)]
  assert.equal(evaluate(loss.next, 1), win - 1)
  assert.equal(evaluate(gain.next, 1), 1 - win)
  assert.deepEqual(search(request(gain.next)).path, [])
  assert.deepEqual(search(request(p, 5), fixed).path, gain.path)
  const blocked = boardAt('Cyan', ['C3'], ['B4', 'A5', 'D4', 'E5'])
  assert.equal(blocked.result?.reason, 'blocked')
  assert.equal(evaluate(blocked), -win)
  const quiet = turnStart(opening().board, 'Cyan', 10, 9, 10)
  const draw = search({ ...request(quiet, 5), drawLimit: 10 }, fixed)
  const end = plan(quiet, draw.path[0], draw.path[1], 10)!.next
  assert.equal(end.result?.winner, 'Draw')
  assert.equal(evaluate(end), 0)
  assert.equal(search(request(end)).path.length, 0)
  assert.equal(plan(quiet, draw.path[0], draw.path[1])!.next.result, null)
})

test('deadline keeps the last completed depth, or one legal complete chain on immediate timeout', () => {
  const p = scenarios['triple-chain']()
  const cold = search(request(p, 5), { budget: 0 })
  assert.equal(path(cold.path), 'A5 C3 E5 G3')
  assert(cold.timedOut)
  let clock = 0
  const d = search(request(opening(), 5), { ...fixed, budget: 24, now: () => clock++ })
  assert(d.timedOut && d.depth === 1 && d.ms <= 25)
  const scores = [...turns(opening())].map((t) => -evaluate(t.next, 1))
  assert.equal(-evaluate(plan(opening(), d.path[0], d.path[1])!.next, 1), Math.max(...scores))
  const timed = search(request(opening(), 5), { budget: 25 })
  assert(timed.timedOut && timed.ms < 150)
})

function fixture() {
  const game = new Match()
  game.computer = 'Amber'
  game.reset(scenarios['amber-chain']())
  const workers: { reply: (path: number[]) => void; terminated: boolean }[] = []
  const status: boolean[] = []
  const cpu = new Computer(
    game,
    4,
    (busy) => status.push(busy),
    () => {
      const job = {
        terminated: false,
        onmessage: null as Worker['onmessage'],
        onerror: null,
        postMessage() {},
        terminate() {
          job.terminated = true
        },
        reply(path: number[]) {
          job.onmessage!.call(
            job as unknown as Worker,
            new MessageEvent('message', { data: { path } }),
          )
        },
      }
      workers.push(job)
      return job
    },
  )
  return { cpu, game, status, workers }
}

test('cancellation terminates the search and rejects a delayed answer during a replacement search', () => {
  const { game, cpu, workers, status } = fixture()
  cpu.update()
  cpu.cancel()
  assert(workers[0].terminated)
  game.reset(scenarios['amber-chain']())
  cpu.update()
  workers[0].reply([8, 17])
  cpu.update()
  assert.deepEqual(status, [true, false, true])
  assert.equal(game.locked, false)
  workers[1].reply([26, 44, 30])
  assert.equal(status.at(-1), false)
  cpu.update()
  assert.equal(game.action?.to, 44)
})

test('a fresh position invalidates both an in-flight reply and an accepted but unplayed path', () => {
  const { game, cpu, workers } = fixture()
  cpu.update()
  game.reset(scenarios['amber-chain']())
  workers[0].reply([26, 44, 30])
  cpu.update()
  assert.equal(workers.length, 2)
  workers[1].reply([26, 44, 30])
  game.reset()
  cpu.update()
  assert.equal(game.action, null)
  assert.deepEqual(game.position, opening())
})

test('one worker drives two normal capture animations, including input lock and handoff', () => {
  const { game, cpu, workers, status } = fixture()
  cpu.update()
  assert(!game.choose(26))
  workers[0].reply([26, 44, 30])
  for (const to of [44, 30]) {
    cpu.update()
    assert.equal(game.phase, 'CAPTURE_ANIMATION')
    assert.equal(game.action?.to, to)
    assert.equal(status.at(-1), false)
    game.finish()
    if (to === 44) assert(!game.choose(30))
  }
  cpu.update()
  assert.equal(workers.length, 1)
  assert(!game.computerTurn)
  assert(game.choose(game.position.playable[0]))
})

test('an incomplete or impossible worker sequence is rejected before the first animation', () => {
  for (const path of [
    [26, 44],
    [26, 44, 17],
    [26, 44, 30, 21],
  ]) {
    const { cpu, game, workers } = fixture()
    cpu.update()
    workers[0].reply(path)
    assert.throws(() => cpu.update(), /Computer move failed/)
    assert.equal(game.action, null)
    assert.equal(game.selected, null)
  }
})
