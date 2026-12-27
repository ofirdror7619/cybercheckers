import type { Position } from '../game/rules.ts'
import { turns, type Turn } from '../game/turns.ts'
import { evaluate, win, type weights } from './evaluation.ts'

export type Level = 1 | 2 | 3 | 4 | 5
export const levels = {
  1: { depth: 0, ms: 30 },
  2: { depth: 1, ms: 45 },
  3: { depth: 3, ms: 75 },
  4: { depth: 5, ms: 160 },
  5: { depth: 10, ms: 550 },
}
export type Request = { position: Position; level: Level; drawLimit: number }
export type Decision = {
  path: number[]
  depth: number
  evaluated: number
  hits: number
  timedOut: boolean
  ms: number
}
type Options = {
  random?: () => number
  now?: () => number
  budget?: number
  weights?: typeof weights
}
type Entry = { depth: number; score: number; bound: 'lower' | 'upper' | 'exact'; best: number }

// IDs and absolute turn numbers do not affect play. Keep ply for mate distance
// and the quiet counter only when the optional draw rule is active.
function key(p: Position, ply: number, drawLimit: number) {
  let result = p.side + '/' + ply + '/' + (drawLimit ? p.quietTurns : 0) + '/'
  p.board.forEach((piece, i) => {
    if (piece)
      result += String.fromCharCode(i + (piece.side === 'Cyan' ? 64 : 128) + (piece.king ? 128 : 0))
  })
  return result
}

function priority(t: Turn) {
  if (t.next.result) return -evaluate(t.next)
  return 100 * t.captures + (t.promote ? 160 : 0) - (t.burn !== null ? 100 : 0)
}

export function search({ position, level, drawLimit }: Request, options: Options = {}): Decision {
  const { now = performance.now.bind(performance), random = Math.random } = options
  const start = now()
  const deadline = start + (options.budget ?? levels[level].ms)
  const result: Decision = { path: [], depth: 0, evaluated: 0, hits: 0, timedOut: false, ms: 0 }
  // All descendants share position.rules. Never share the table across
  // requests, even if a later match starts from the same board.
  const table = new Map<string, Entry>()
  const expired = Symbol()
  function check() {
    if (result.path.length && now() >= deadline) throw expired
  }
  function leaf(p: Position, ply: number) {
    result.evaluated++
    return evaluate(p, ply, level === 2, options.weights)
  }

  function negamax(p: Position, depth: number, ply: number, alpha: number, beta: number): number {
    check()
    if (p.result || !depth) return leaf(p, ply)
    const id = level === 5 ? key(p, ply, drawLimit) : ''
    const entry = table.get(id)
    if (entry && entry.depth >= depth) {
      result.hits++
      if (entry.bound === 'exact') return entry.score
      if (entry.bound === 'lower') alpha = Math.max(alpha, entry.score)
      else beta = Math.min(beta, entry.score)
      if (alpha >= beta) return entry.score
    }
    const lower = alpha
    const children = [...turns(p, drawLimit, check)]
    // A stored index is in the stable engine order, including branched chains.
    const preferred = entry && children[entry.best]
    const ordered =
      level < 4
        ? children
        : children
            .slice()
            .sort((a, b) =>
              a === preferred ? -1 : b === preferred ? 1 : priority(b) - priority(a),
            )
    let score = -Infinity
    let best = ordered[0]
    for (const t of ordered) {
      const value = -negamax(t.next, depth - 1, ply + 1, -beta, -alpha)
      if (value > score) {
        score = value
        best = t
      }
      alpha = Math.max(alpha, value)
      if (alpha >= beta) break
    }
    if (id && table.size < 50_000) {
      const bound = score <= lower ? 'upper' : score >= beta ? 'lower' : 'exact'
      table.set(id, { depth, score, bound, best: children.indexOf(best) })
    }
    return score
  }

  try {
    const roots: Turn[] = []
    for (const t of turns(position, drawLimit, check)) {
      // Keep a complete, legal fallback even on a cold worker with no budget.
      if (!roots.length) result.path = t.path
      roots.push(t)
    }
    // Shuffle ties once. Tests and tournaments inject a seeded random source.
    for (let i = roots.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[roots[i], roots[j]] = [roots[j], roots[i]]
    }
    if (level === 1) {
      // Capture paths get two tickets, walks (even costly ones) get one.
      const bag = roots.concat(roots.filter((t) => t.captures))
      if (bag.length) result.path = bag[Math.floor(random() * bag.length)].path
    } else if (roots.length) {
      if (level >= 4) roots.sort((a, b) => priority(b) - priority(a))
      for (let depth = 1; depth <= levels[level].depth; depth++) {
        let best = roots[0]
        let score = -Infinity
        for (const t of roots) {
          const value = -negamax(t.next, depth - 1, 1, -Infinity, -score)
          if (value > score) {
            score = value
            best = t
          }
        }
        // Never replace a completed iteration with a partially searched one.
        result.path = best.path
        result.depth = depth
        if (Math.abs(score) >= win - depth) break
        roots.splice(roots.indexOf(best), 1)
        roots.unshift(best)
      }
      if (level === 2 && random() < 0.18) {
        result.path = roots[Math.floor(random() * roots.length)].path
      }
    }
  } catch (e) {
    if (e !== expired) throw e
    result.timedOut = true
  }
  result.ms = now() - start
  return result
}
