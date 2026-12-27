export type GameRules = Readonly<{
  allowFlyingQueen: boolean
  allowLongRangeQueenCombos: boolean
  allowBackwardContinuationCapture: boolean
}>

export const defaultRules: GameRules = Object.freeze({
  allowFlyingQueen: true,
  allowLongRangeQueenCombos: true,
  allowBackwardContinuationCapture: true,
})

// All values are primitives. A shallow frozen copy fully isolates a match
// from later edits, and can be shared by every descendant of its position.
export function snapshotRules(rules: GameRules): GameRules {
  return Object.isFrozen(rules) ? rules : Object.freeze({ ...rules })
}
