import { opening, legal, plan, type Action, type Position, type Side } from './rules.ts'
import { defaultRules, snapshotRules, type GameRules } from './config.ts'

export type Phase =
  | 'READY'
  | 'SELECTED'
  | 'MOVE_ANIMATION'
  | 'CAPTURE_ANIMATION'
  | 'CHAIN_CAPTURE'
  | 'BURN_ANIMATION'
  | 'PROMOTION_ANIMATION'
  | 'TURN_RESOLUTION'
  | 'GAME_OVER'
export type Speed = 'cinematic' | 'fast' | 'reduced'

const durations = {
  MOVE_ANIMATION: 660,
  CAPTURE_ANIMATION: 1980,
  BURN_ANIMATION: 1630,
  PROMOTION_ANIMATION: 650,
}

export class Match {
  private state: Position
  private pending: Action | null = null
  private stage: Phase = 'READY'
  private elapsed = 0
  private duration = 1
  selected: number | null = null
  last: Action | null = null
  revision = 0
  speed: Speed = 'cinematic'
  drawLimit = 0
  computer: Side | null = null

  constructor(rules: GameRules = defaultRules) {
    this.state = opening(rules)
  }

  get computerTurn() {
    return !this.state.result && this.state.side === this.computer
  }

  get position() {
    return this.state
  }
  get phase() {
    return this.stage
  }
  get action() {
    return this.pending
  }
  get promoting() {
    return (
      this.stage === 'PROMOTION_ANIMATION' ||
      (this.stage === 'TURN_RESOLUTION' && !!this.pending?.promote)
    )
  }
  get displayBoard() {
    // At promotion the last walk, capture and any penalty have already played.
    return this.promoting ? this.pending!.next.board : this.state.board
  }
  get progress() {
    return Math.min(1, this.elapsed / this.duration)
  }
  get locked() {
    return !!this.pending || !!this.state.result
  }
  canPlay(square: number) {
    return !this.locked && this.state.playable.includes(square)
  }
  get choices() {
    return this.selected === null || this.locked ? [] : legal(this.state, this.selected)
  }

  reset(position = opening(this.state.rules)) {
    // Deserialized review positions lose their frozen property descriptors.
    const rules = snapshotRules(position.rules)
    this.state = rules === position.rules ? position : { ...position, rules }
    this.pending = this.last = null
    this.settle()
  }

  private settle() {
    this.selected = this.state.chain
    this.stage = this.state.result
      ? 'GAME_OVER'
      : this.selected !== null
        ? 'CHAIN_CAPTURE'
        : 'READY'
    this.elapsed = 0
    this.revision++
  }

  cancel() {
    if (!this.computerTurn && !this.locked && this.state.chain === null) this.settle()
  }

  choose(square: number, actor: 'human' | 'computer' = 'human'): boolean {
    if (this.locked || this.computerTurn !== (actor === 'computer')) return false
    if (this.selected !== null) {
      const action = plan(this.state, this.selected, square, this.drawLimit)
      if (action) {
        this.pending = action
        this.animate(action.victim === null ? 'MOVE_ANIMATION' : 'CAPTURE_ANIMATION')
        return true
      }
      if (square === this.selected && this.state.chain === null) {
        this.cancel()
        return true
      }
    }
    if (this.state.chain !== null || !this.canPlay(square)) return false
    this.selected = square
    this.stage = 'SELECTED'
    this.revision++
    return true
  }

  private animate(stage: keyof typeof durations) {
    this.stage = stage
    this.duration =
      durations[stage] * (this.speed === 'cinematic' ? 1 : this.speed === 'fast' ? 0.48 : 0.2)
    this.elapsed = 0
    this.revision++
  }

  // Begin each stage on its own frame, even under a long frame or a throttled tab.
  tick(ms: number) {
    if (!this.pending) return
    if (this.stage === 'TURN_RESOLUTION') {
      this.finish()
      return
    }
    this.elapsed += Math.max(0, ms)
    if (this.elapsed < this.duration) return
    if (this.stage === 'MOVE_ANIMATION' && this.pending.burn !== null) {
      this.animate('BURN_ANIMATION')
    } else if (this.pending.promote && this.stage !== 'PROMOTION_ANIMATION') {
      this.animate('PROMOTION_ANIMATION')
    } else {
      this.stage = 'TURN_RESOLUTION'
      this.revision++
    }
  }

  // Normal playback and recovery both use the same idempotent commit.
  finish() {
    if (!this.pending) return
    this.state = this.pending.next
    this.last = this.pending
    this.pending = null
    this.settle()
  }
}
