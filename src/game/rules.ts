export type Side = 'Cyan' | 'Amber'
export type Piece = Readonly<{ side: Side; id: number; king: boolean }>
export type Board = readonly (Piece | null)[]
export type Move = Readonly<{ from: number; to: number; victim: number | null }>
export type Result = Readonly<{
  winner: Side | 'Draw'
  reason: 'elimination' | 'blocked' | 'quiet limit'
}>
export type Position = Readonly<{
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

function moves(board: Board, from: number, jumpsOnly: boolean): Move[] {
  const piece = board[from]
  const out: Move[] = []
  if (!piece) return out
  for (const dy of piece.king ? [-1, 1] : [piece.side === 'Cyan' ? -1 : 1]) {
    for (const dx of [-1, 1]) {
      if (!inside(col(from) + dx) || !inside(row(from) + dy)) continue
      const step = dx + 8 * dy
      const near = from + step
      const far = near + step
      if (!board[near]) {
        if (!jumpsOnly) out.push({ from, to: near, victim: null })
      } else if (
        board[near].side !== piece.side &&
        inside(col(from) + 2 * dx) &&
        inside(row(from) + 2 * dy) &&
        !board[far]
      ) {
        out.push({ from, to: far, victim: near })
      }
    }
  }
  return out
}

export function legal(p: Position, from: number): Move[] {
  if (p.result || p.board[from]?.side !== p.side || (p.chain !== null && p.chain !== from)) return []
  return moves(p.board, from, p.chain !== null)
}

export function turnStart(board: Board, side: Side, turn = 1, quietTurns = 0, drawLimit = 0): Position {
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
    const options = moves(board, square, false)
    if (options.length) playable.push(square)
    if (options.some((m) => m.victim !== null)) threats.push(square)
  })
  let result: Result | null = null
  if (!theirs || !mine) result = { winner: theirs ? opponent(side) : side, reason: 'elimination' }
  else if (!playable.length) result = { winner: opponent(side), reason: 'blocked' }
  else if (drawLimit > 0 && quietTurns >= drawLimit) result = { winner: 'Draw', reason: 'quiet limit' }
  return {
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

export function opening(): Position {
  return turnStart(
    Array.from({ length: 64 }, (_, id) => {
      if (!dark(id) || (row(id) > 2 && row(id) < 5)) return null
      return { id, side: row(id) < 3 ? 'Amber' : 'Cyan', king: false }
    }),
    'Cyan',
  )
}

export function plan(p: Position, from: number, to: number, drawLimit = 0): Action | null {
  const move = legal(p, from).find((m) => m.to === to)
  if (!move) return null
  const board = p.board.slice()
  const mover = board[from]!
  const promote = !mover.king && row(to) === (p.side === 'Cyan' ? 0 : 7)
  board[from] = null
  board[to] = promote ? { ...mover, king: true } : mover
  let burn: number | null = null
  if (move.victim !== null) {
    board[move.victim] = null
    if (!promote && moves(board, to, true).length) {
      const next = { ...p, board, chain: to, playable: [to], quietTurns: 0 }
      return { ...move, burn, promote, next }
    }
  } else if (p.threats.length) {
    burn = p.threats.includes(from) ? to : p.threats[0]
    board[burn] = null
  }
  const quiet = move.victim === null && burn === null && !promote ? p.quietTurns + 1 : 0
  const next = turnStart(board, opponent(p.side), p.turn + 1, quiet, drawLimit)
  return { ...move, promote, burn, next }
}
