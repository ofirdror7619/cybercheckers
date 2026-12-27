import { col, legal, opponent, row, turnStart, type Position } from '../game/rules.ts'

export const win = 100_000
export const weights = {
  warrior: 100,
  queen: 275,
  advance: 4,
  centre: 3,
  support: 5,
  mobility: 2,
  promotion: 26,
  threat: 18,
  initiative: 32,
}

// Measure each side's options with the actual initial-jump and queen rules.
// Burning walks have no mobility bonus. A vulnerable queen is worth more.
function activity(p: Position, w: typeof weights, moving: boolean) {
  let score = 0
  const victims = new Set<number>()
  for (const from of p.playable) {
    let canCrown = false
    for (const { victim, to } of legal(p, from)) {
      if (victim !== null) victims.add(victim)
      else if (p.threats.length) continue
      score += w.mobility
      if (!p.board[from]!.king && row(to) === (p.side === 'Cyan' ? 0 : 7)) {
        // This is only pressure on the back rank. Actual promotion is scored
        // from the board after a whole turn, including any forced jumps away.
        canCrown = true
      }
    }
    if (canCrown) score += w.promotion
  }
  for (const i of victims) score += w.threat * (p.board[i]!.king ? 2 : 1)
  return score + (moving && victims.size ? w.initiative : 0)
}

// Always score from the side to move, including when its last piece burned.
export function evaluate(p: Position, ply = 0, materialOnly = false, w = weights) {
  if (p.result) {
    if (p.result.winner === 'Draw') return 0
    return p.result.winner === p.side ? win - ply : ply - win
  }
  let score = 0
  p.board.forEach((piece, i) => {
    if (!piece) return
    let value = piece.king ? w.queen : w.warrior
    if (!materialOnly) {
      const x = col(i),
        y = row(i)
      const cyan = piece.side === 'Cyan'
      if (!piece.king) value += w.advance * (cyan ? 7 - y : y)
      value += w.centre * Math.min(x, 7 - x, y, 7 - y)
      const rear = i + (cyan ? 8 : -8)
      if (x > 0 && p.board[rear - 1]?.side === piece.side) value += w.support
      if (x < 7 && p.board[rear + 1]?.side === piece.side) value += w.support
    }
    score += piece.side === p.side ? value : -value
  })
  if (materialOnly) return score
  const other = turnStart(p.board, opponent(p.side), p.turn, p.quietTurns, 0, p.rules)
  return score + activity(p, w, true) - activity(other, w, false)
}
