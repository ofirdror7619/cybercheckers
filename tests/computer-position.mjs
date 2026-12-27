import { opening, plan } from '../src/game/rules.ts'
import { moveIndices } from './endgame.mjs'

// A legal midgame from the tournament. The human can walk F6-E5, burning
// D6 and giving the Cyan computer a double jump to the promotion row.
export function beforeCrown() {
  let p = opening()
  for (const move of 'G3-F4 B6-A5 H2-G3 F6-G5 A3-B4 A7-B6 B2-A3 G7-F6 A1-B2 G5-H4 B4-C5 F8-G7 C3-D4'.split(
    ' ',
  )) {
    p = plan(p, ...moveIndices(move)).next
  }
  return p
}
