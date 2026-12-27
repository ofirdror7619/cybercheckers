import { defaultRules, snapshotRules, type GameRules } from './config.ts'

export type Side = 'Cyan' | 'Amber'
export type Piece = Readonly<{ side: Side; id: number; king: boolean }>
export type Board = readonly (Piece | null)[]
export type Move = Readonly<{ from: number; to: number; victim: number | null }>
export type Result = Readonly<{
  winner: Side | 'Draw'
  reason: 'elimination' | 'blocked' | 'quiet limit'
}>
export type Position = Readonly<{
  rules: GameRules
  board: Board
  side: Side
  turn: number
  chain: number | null
  threats: readonly number[]
  playable: readonly number[]
  quietTurns: number
  result: Result | null
}>
export type Action = Move &
  Readonly<{
    // The completed turn produced a new king. Always false for a continuing jump.
    promote: boolean
    burn: number | null
    next: Position
  }>

export const col = (i: number) => i % 8
export const row = (i: number) => Math.floor(i / 8)
export const dark = (i: number) => (col(i) + row(i)) % 2 === 1
export const coordinate = (i: number) => 'ABCDEFGH'[col(i)] + (8 - row(i))
export const opponent = (side: Side) => (side === 'Cyan' ? 'Amber' : 'Cyan')
const inside = (v: number) => v >= 0 && v < 8

type MovePhase = 'initial' | 'continuation'

function moves(board: Board, from: number, phase: MovePhase, rules: GameRules): Move[] {
  const piece = board[from]
  const out: Move[] = []
  if (!piece || !dark(from)) return out
  const forward = piece.side === 'Cyan' ? -1 : 1
  const bothWays =
    piece.king || (phase === 'continuation' && rules.allowBackwardContinuationCapture)
  const canCrossEmptySquares =
    piece.king && rules.allowFlyingQueen && (phase === 'initial' || rules.allowLongRangeQueenCombos)
  for (const dy of [-1, 1]) {
    if (!bothWays && dy !== forward) continue
    for (const dx of [-1, 1]) {
      const step = dx + 8 * dy
      let x = col(from) + dx
      let y = row(from) + dy
      while (inside(x) && inside(y)) {
        const square = x + 8 * y
        const blocker = board[square]
        if (blocker) {
          // The first occupied square ends the ray, even for a king.
          const landing = square + step
          if (blocker.side !== piece.side && inside(x + dx) && inside(y + dy) && !board[landing])
            out.push({ from, to: landing, victim: square })
          break
        }
        if (phase === 'initial') out.push({ from, to: square, victim: null })
        if (!canCrossEmptySquares) break
        x += dx
        y += dy
      }
    }
  }
  return out
}

export function legal(p: Position, from: number): Move[] {
  if (p.result || p.board[from]?.side !== p.side || (p.chain !== null && p.chain !== from))
    return []
  return moves(p.board, from, p.chain === null ? 'initial' : 'continuation', p.rules)
}

export function turnStart(
  board: Board,
  side: Side,
  turn = 1,
  quietTurns = 0,
  drawLimit = 0,
  rules: GameRules = defaultRules,
): Position {
  const threats: number[] = []
  const playable: number[] = []
  let mine = 0,
    theirs = 0
  board.forEach((piece, square) => {
    if (!piece) return
    if (piece.side !== side) {
      theirs++
      return
    }
    mine++
    const options = moves(board, square, 'initial', rules)
    if (options.length) playable.push(square)
    if (options.some((m) => m.victim !== null)) threats.push(square)
  })
  let result: Result | null = null
  if (!theirs || !mine) result = { winner: theirs ? opponent(side) : side, reason: 'elimination' }
  else if (!playable.length) result = { winner: opponent(side), reason: 'blocked' }
  else if (drawLimit > 0 && quietTurns >= drawLimit)
    result = { winner: 'Draw', reason: 'quiet limit' }
  return {
    rules: snapshotRules(rules),
    board,
    side,
    turn,
    quietTurns,
    threats,
    playable: result ? [] : playable,
    chain: null,
    result,
  }
}

export function opening(rules: GameRules = defaultRules): Position {
  return turnStart(
    Array.from({ length: 64 }, (_, id) => {
      if (!dark(id) || (row(id) > 2 && row(id) < 5)) return null
      return { id, side: row(id) < 3 ? 'Amber' : 'Cyan', king: false }
    }),
    'Cyan',
    1,
    0,
    0,
    rules,
  )
}

// Called only after all required captures and any burn. No path history is needed.
function promoteAtTurnEnd(board: (Piece | null)[], finalSquare: number): boolean {
  const piece = board[finalSquare]
  if (!piece || piece.king) return false
  const promotionRow = piece.side === 'Cyan' ? 0 : 7
  if (row(finalSquare) !== promotionRow) return false
  board[finalSquare] = { ...piece, king: true }
  return true
}

export function plan(p: Position, from: number, to: number, drawLimit = 0): Action | null {
  const move = legal(p, from).find((m) => m.to === to)
  if (!move) return null
  const board = p.board.slice()
  const mover = board[from]!
  board[from] = null
  board[to] = mover
  let burn: number | null = null
  if (move.victim !== null) {
    board[move.victim] = null
    // The warrior keeps its original abilities throughout the chain.
    if (moves(board, to, 'continuation', p.rules).length) {
      const next: Position = {
        rules: p.rules,
        board,
        side: p.side,
        turn: p.turn,
        chain: to,
        threats: p.threats,
        playable: [to],
        quietTurns: 0,
        result: null,
      }
      return { ...move, burn: null, promote: false, next }
    }
  } else if (p.threats.length) {
    burn = p.threats.includes(from) ? to : p.threats[0]
    board[burn] = null
  }
  const promote = promoteAtTurnEnd(board, to)
  const quiet = move.victim === null && burn === null && !promote ? p.quietTurns + 1 : 0
  const next = turnStart(board, opponent(p.side), p.turn + 1, quiet, drawLimit, p.rules)
  return { ...move, promote, burn, next }
}
