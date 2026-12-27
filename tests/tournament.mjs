// Run the shipping search with real clocks. Seeds fix the starting positions,
// tie breaks and mistakes. CPU scheduling can still change the last full depth.
import { Worker, parentPort, workerData } from 'node:worker_threads'
import { cpus, availableParallelism } from 'node:os'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { levels, search } from '../src/ai/search.ts'
import { weights } from '../src/ai/evaluation.ts'
import { coordinate, opening, plan } from '../src/game/rules.ts'
import { turns } from '../src/game/turns.ts'
import { boardAt } from './scenarios.ts'

function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
}

const starts = Array.from({ length: 12 }, (_, i) => {
  const random = rng(35791 + i)
  let p = opening()
  for (let n = 0; n < 2 * i; n++) {
    const all = [...turns(p)]
    const safe = all.filter((t) => t.burn === null)
    p = safe[Math.floor(random() * safe.length)].next
  }
  return p
})
starts.push(
  boardAt('Amber', ['D4', 'F4', 'H2', 'A3'], ['C5', 'A7', 'G7']),
  boardAt('Cyan', ['B6', 'F2', 'A3'], ['C7', 'E7', 'G7', 'D4', 'H4']),
  boardAt('Amber', ['C3', 'A3', 'G5', 'F4'], ['D6', 'A7', 'H6', 'F8'], ['C3', 'H6']),
  boardAt('Cyan', ['A1', 'A3', 'H2', 'D2'], ['D4', 'G3', 'B8', 'H6', 'C7'], ['A1', 'B8']),
)
const candidates = {
  standard: weights,
  cheapQueen: { ...weights, queen: 175 },
  material: {
    ...weights,
    advance: 0,
    centre: 0,
    support: 0,
    mobility: 0,
    promotion: 0,
    threat: 0,
    initiative: 0,
  },
}
const round = (n) => +n.toFixed(3)
const cap = 110
function play({ start, seed, Cyan, Amber }) {
  let position = starts[start]
  const random = rng(seed)
  const moves = [],
    stats = {}
  let illegal = 0
  while (!position.result && moves.length < cap) {
    const who = position.side === 'Cyan' ? Cyan : Amber
    const level = typeof who === 'number' ? who : 3
    const d = search({ position, level, drawLimit: 0 }, { random, weights: candidates[who] })
    const s = (stats[who] ??= {
      decisions: 0,
      ms: 0,
      maxMs: 0,
      depth: 0,
      maxDepth: 0,
      evaluated: 0,
      hits: 0,
      timeouts: 0,
    })
    s.decisions++
    s.ms += d.ms
    s.maxMs = Math.max(s.maxMs, d.ms)
    s.maxDepth = Math.max(s.maxDepth, d.depth)
    s.depth += d.depth
    s.evaluated += d.evaluated
    s.hits += d.hits
    s.timeouts += Number(d.timedOut)
    const before = position
    for (let i = 1; i < d.path.length; i++) {
      const action = plan(position, d.path[i - 1], d.path[i])
      if (!action || position.side !== before.side) {
        illegal++
        break
      }
      position = action.next
    }
    if (position.chain !== null || position.turn !== before.turn + 1) illegal++
    moves.push(d.path.map(coordinate).join(''))
    if (illegal) break
  }
  for (const s of Object.values(stats)) {
    s.ms = round(s.ms)
    s.maxMs = round(s.maxMs)
  }
  return { start, seed, Cyan, Amber, result: position.result, illegal, stats, moves }
}

if (parentPort) {
  for (const game of workerData) parentPort.postMessage(play(game))
} else {
  const tune = process.argv.includes('--tune')
  const ids = tune ? Object.keys(candidates) : [1, 2, 3, 4, 5]
  const jobs = []
  for (let start = 0; start < starts.length; start++) {
    for (const [i, a] of ids.entries())
      for (const b of ids.slice(i + 1)) {
        const seed = 82913 + start * 73
        jobs.push({ start, seed, Cyan: a, Amber: b }, { start, seed, Cyan: b, Amber: a })
      }
  }
  const games = []
  const workers = Math.min(7, Math.max(1, availableParallelism() - 2))
  await Promise.all(
    Array.from(
      { length: workers },
      (_, i) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), {
            workerData: jobs.filter((_, j) => j % workers === i),
          })
          worker.on('message', (game) => {
            games.push(game)
            if (games.length % 20 === 0) console.log(games.length, '/', jobs.length)
          })
          worker.on('error', reject)
          worker.on('exit', (code) => (code ? reject(Error('Worker exit ' + code)) : resolve()))
        }),
    ),
  )
  assert.equal(games.length, jobs.length)
  games.sort(
    (a, b) =>
      a.start - b.start ||
      ids.indexOf(a.Cyan) - ids.indexOf(b.Cyan) ||
      ids.indexOf(a.Amber) - ids.indexOf(b.Amber),
  )
  const summary = ids.map((id) => {
    const played = games.filter((g) => g.Cyan === id || g.Amber === id)
    const wins = played.filter((g) => g.result && g[g.result.winner] === id)
    const sum = (key) => played.reduce((n, g) => n + (g.stats[id]?.[key] ?? 0), 0)
    const max = (key) => Math.max(...played.map((g) => g.stats[id]?.[key] ?? 0))
    const decisions = sum('decisions')
    return {
      id,
      wins: wins.length,
      games: played.length,
      winPercent: round((wins.length * 100) / played.length),
      capped: played.filter((g) => !g.result).length,
      decisions,
      meanMs: round(sum('ms') / decisions),
      maxMs: max('maxMs'),
      depth: round(sum('depth') / decisions),
      maxDepth: max('maxDepth'),
      evaluations: sum('evaluated'),
      perMove: round(sum('evaluated') / decisions),
      hits: sum('hits'),
      timeouts: sum('timeouts'),
      winsAgainst: Object.fromEntries(
        ids
          .filter((b) => id !== b)
          .map((b) => [b, wins.filter((g) => g.Cyan === b || g.Amber === b).length]),
      ),
    }
  })
  const illegal = games.reduce((sum, g) => sum + g.illegal, 0)
  console.table(summary)
  for (const s of summary) console.log(s.id, s.winsAgainst)
  const report = {
    node: process.version,
    cpu: cpus()[0].model,
    workers,
    levels,
    weights: tune ? candidates : weights,
    cap,
    illegal,
    summary,
    games,
  }
  await mkdir('evidence/phase3', { recursive: true })
  await writeFile(
    'evidence/phase3/' + (tune ? 'weights' : 'tournament') + '.json',
    JSON.stringify(report) + '\n',
  )
  assert.equal(illegal, 0)
}
