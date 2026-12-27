import { legal, plan, type Position } from './rules.ts'

export type Turn = {
  path: number[]
  next: Position
  captures: number
  burn: number | null
  promote: boolean
}

// The root can also be a partially played chain after graphics recovery.
// Only yield after the engine has handed over the turn or ended the game.
export function* turns(
  position: Position,
  drawLimit = 0,
  checkpoint?: () => void,
  prefix: number[] = [],
): Generator<Turn> {
  for (const from of position.playable) {
    for (const { to } of legal(position, from)) {
      checkpoint?.()
      const { next, victim, burn, promote } = plan(position, from, to, drawLimit)!
      const path = prefix.length ? [...prefix, to] : [from, to]
      if (next.chain !== null) yield* turns(next, drawLimit, checkpoint, path)
      else yield { path, next, captures: victim === null ? 0 : path.length - 1, burn, promote }
    }
  }
}
