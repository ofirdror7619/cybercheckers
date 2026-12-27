import { defaultRules, snapshotRules, type GameRules } from './game/config.ts'

const key = 'cybercheckers.rules'
let unsaved: GameRules | undefined

export function readRules(): GameRules {
  if (unsaved) return unsaved
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!stored || typeof stored !== 'object') return defaultRules
    const flag = (name: keyof GameRules) =>
      typeof stored[name] === 'boolean' ? stored[name] : defaultRules[name]
    return snapshotRules({
      allowFlyingQueen: flag('allowFlyingQueen'),
      allowLongRangeQueenCombos: flag('allowLongRangeQueenCombos'),
      allowBackwardContinuationCapture: flag('allowBackwardContinuationCapture'),
    })
  } catch {
    return defaultRules
  }
}

export function saveRules(rules: GameRules) {
  try {
    localStorage.setItem(key, JSON.stringify(rules))
    unsaved = undefined
  } catch {
    // A browser that blocks storage can still use the new rules on restart.
    unsaved = snapshotRules(rules)
  }
}
