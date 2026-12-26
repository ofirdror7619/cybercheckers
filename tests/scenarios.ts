import { coordinate, dark, opening, turnStart, type Piece, type Side } from '../src/game/rules.ts'

// Keep the opening army IDs so the same Babylon actors can play any review position.
export function boardAt(side: Side, cyan: string[], amber: string[], kings: string[] = []) {
  const initial = opening().board
  const board: (Piece | null)[] = Array(64).fill(null)
  for (const team of ['Cyan', 'Amber'] as const) {
    const army = initial.filter((p) => p?.side === team)
    const squares = team === 'Cyan' ? cyan : amber
    squares.forEach((name, index) => {
      const square = board.findIndex((_, i) => coordinate(i) === name)
      const piece = army[index]
      if (!piece || square < 0 || !dark(square) || board[square])
        throw Error('Invalid square ' + name)
      board[square] = { ...piece, king: kings.includes(name) }
    })
  }
  return turnStart(board, side)
}

export const scenarios = {
  'amber-chain': () => boardAt('Amber', ['D4', 'F4', 'H2'], ['C5', 'A7']),
  'forward-chain': () => boardAt('Amber', ['B6', 'D4', 'H2'], ['A7']),
  'triple-chain': () => boardAt('Amber', ['B4', 'D4', 'F4', 'H2'], ['A5']),
  'free-path': () => boardAt('Cyan', ['C3'], ['B4', 'D4', 'F6', 'F4', 'F2']),
  'backward-only': () => boardAt('Cyan', ['C3'], ['D2']),
  'king-travel': () => boardAt('Cyan', ['D4'], ['A3'], ['D4']),
  'king-capture': () => boardAt('Cyan', ['A1'], ['D4', 'H2'], ['A1']),
  'king-chain': () => boardAt('Cyan', ['A1', 'A3'], ['D4', 'G3', 'B8'], ['A1']),
  'king-blocked': () => boardAt('Cyan', ['D4', 'F6'], ['B6', 'A7', 'G7', 'F2', 'G1'], ['D4', 'G1']),
  'king-burn': () => boardAt('Cyan', ['F6', 'A3'], ['C3', 'H2'], ['F6']),
  'walk-crown': () => boardAt('Cyan', ['C7'], ['H6']),
  'jump-crown': () => boardAt('Cyan', ['D6'], ['E7', 'C5']),
  'chain-crown': () => boardAt('Cyan', ['B4'], ['C5', 'E7', 'A7']),
  'leave-row': () => boardAt('Cyan', ['D6'], ['E7', 'G7', 'C5']),
  'return-row': () => boardAt('Cyan', ['B6'], ['C7', 'E7', 'G7', 'D4']),
}

export function scenario(name: string) {
  if (Object.hasOwn(scenarios, name)) return scenarios[name as keyof typeof scenarios]()
}
