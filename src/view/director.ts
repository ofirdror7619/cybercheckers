import type { Scene } from '@babylonjs/core/scene'
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import type { Match } from '../game/match.ts'
import type { Side } from '../game/rules.ts'
import { Warrior, baseplate, forge } from './warrior.ts'
import { Effects, marker } from './effects.ts'
import { metal, X, Z, TAU } from './geometry.ts'
import type { Sound } from '../audio.ts'

const span = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)))
const ease = (t: number) => t * t * (3 - 2 * t)
const heading = (side: Side) => (side === 'Cyan' ? 0.31 : Math.PI + 0.31)
const pulsePeriodMs = 1000

export class Director {
  readonly actors = new Map<number, Warrior>()
  readonly effects: Effects
  private warning
  private idleBase
  private playableBase
  private selectedBase
  private pulseTime = 0
  private revision = -1
  private impact = false
  private fired = false
  private steps = 0
  private time = 0
  private lastTurn = 1
  private audio: Sound

  constructor(scene: Scene, game: Match, shadows: ShadowGenerator, audio: Sound) {
    this.audio = audio
    const alloy = metal(scene, 'armored alloy', 0.48, 0.33)
    // The diode map carries both team colors. One material per state serves both armies.
    this.idleBase = metal(scene, 'idle base', 0.39, 0.48)
    this.playableBase = metal(scene, 'playable base', 0.39, 0.48)
    this.selectedBase = metal(scene, 'selected base', 0.39, 0.48)
    this.idleBase.emissiveIntensity = 0.47
    this.selectedBase.emissiveIntensity = 2.8
    // The diode's strongest channel can saturate. Lift the same metal disc as well
    // so selection stays distinct even at the crest of the pulse or with glow off.
    this.selectedBase.albedoColor.set(3, 3, 3)
    for (const faction of ['Cyan', 'Amber'] as const) {
      const body = forge(scene, faction, alloy)
      const foot = baseplate(scene, faction, this.idleBase)
      const crown = baseplate(scene, faction, alloy, true)
      for (const piece of game.position.board)
        if (piece?.side === faction) {
          const w = new Warrior(scene, piece.id, body, foot, crown)
          this.actors.set(piece.id, w)
          shadows.addShadowCaster(w.body, false)
        }
      for (const m of [body, foot, crown]) m.dispose()
    }
    this.effects = new Effects(scene)
    this.warning = marker(scene, 'burn')
    this.warning.setEnabled(false)
  }

  private align(game: Match) {
    this.revision = game.revision
    // The final frame still belongs to the same action. Keep its one-shot cues latched.
    if (game.phase === 'TURN_RESOLUTION') return
    if (this.lastTurn !== game.position.turn) this.pulseTime = 0
    for (const w of this.actors.values()) {
      w.body.setEnabled(false)
      w.crown.setEnabled(false)
      w.plinth.setEnabled(false)
    }
    game.displayBoard.forEach((piece, i) => {
      if (!piece) return
      const w = this.actors.get(piece.id)!
      w.body.setEnabled(true)
      w.plinth.setEnabled(true)
      w.setKing(piece.king)
      w.plinth.material = !game.canPlay(i)
        ? this.idleBase
        : game.selected === i
          ? this.selectedBase
          : this.playableBase
      w.body.rotation.set(0, heading(piece.side), 0)
      w.plinth.scaling.setAll(1)
      w.body.position.set(X(i), 0, Z(i))
      w.plinth.position.copyFrom(w.body.position)
      w.body.metadata.square = i
      w.pose(0)
    })
    this.warning.setEnabled(false)
    this.effects.stop(!game.action)
    if (game.phase === 'PROMOTION_ANIMATION') this.audio.cue('crown')
    this.lastTurn = game.position.turn
    this.impact = false
    this.fired = false
    this.steps = 0
  }

  frame(game: Match, ms: number) {
    if (game.revision !== this.revision) this.align(game)
    const reduced = (this.effects.reduced = game.speed === 'reduced')
    // Update just one shared uniform on the existing frame clock.
    if (!game.locked && game.phase !== 'CHAIN_CAPTURE') {
      this.pulseTime = (this.pulseTime + ms) % pulsePeriodMs
      this.playableBase.emissiveIntensity = 1.17 + 0.7 * Math.cos((TAU * this.pulseTime) / pulsePeriodMs)
    }
    this.time += ms * 0.002
    for (const [id, w] of this.actors)
      if (w.body.isEnabled() && !reduced) {
        const action = game.action
        if (action && game.position.board[action.from]?.id === id) continue
        w.breathe(Math.sin(this.time + id) * 0.009)
      }
    const act = game.action
    if (act && game.promoting) {
      const promoted = this.actors.get(game.displayBoard[act.to]!.id)!
      promoted.setKing(true, ease(game.progress))
    } else if (act) {
      const p = game.position
      const at = (i: number) => this.actors.get(p.board[i]!.id)!
      const { from, to, victim, burn } = act
      const attacker = at(from)
      const t = game.progress
      const capture = victim !== null
      const burning =
        burn !== null && (game.phase === 'BURN_ANIMATION' || game.phase === 'TURN_RESOLUTION')
      const walk = burning ? 1 : t
      const stride = capture ? span(walk, 0, 0.31) + span(walk, 0.68, 1) : walk
      const step = Math.floor(stride * 2.35)
      if (step > this.steps && !burning && !reduced) this.audio.cue('step')
      this.steps = step
      const dx = X(to) - X(from),
        dz = Z(to) - Z(from)
      // Keep the original hammer reach regardless of the distance to the planned victim.
      const approach = capture ? (Math.abs(X(victim) - X(from)) - 0.72) / Math.abs(dx) : 0
      const travel = capture
        ? approach * ease(span(walk, 0, 0.32)) + (1 - approach) * ease(span(walk, 0.69, 1))
        : ease(walk)
      const x = X(from) + dx * travel,
        z = Z(from) + dz * travel
      const turn = heading(p.side)
      const diff = Math.atan2(dx, dz) - turn
      const angle = Math.atan2(Math.sin(diff), Math.cos(diff))
      const face = ease(span(walk, 0, 0.19)) * (1 - ease(span(walk, 0.77, 1)))
      const bob = reduced ? 0 : Math.abs(Math.sin(stride * TAU)) * 0.065
      attacker.body.position.set(x, bob, z)
      attacker.plinth.position.set(x, 0, z)
      attacker.body.rotation.y = turn + angle * face
      attacker.pose(reduced ? 0 : Math.sin(stride * TAU), capture ? walk : -1)
      if (capture) {
        const victimBody = at(victim)
        const crush = ease(span(t, 0.602, 0.785))
        victimBody.body.rotation.x = -crush * 1.3
        victimBody.scaleBody(1 - crush)
        victimBody.plinth.scaling.setAll(1 - crush)
        const hit = t >= 0.6 && !this.impact
        if (hit) {
          this.impact = true
          this.audio.cue('strike')
        }
        this.effects.set(X(victim), Z(victim), t >= 0.6 ? 1 - span(t, 0.6, 0.74) : 0, false, hit)
      }
      if (burning) {
        const coward = burn === to ? attacker : at(burn)
        const fade = ease(span(t, 0.54, 0.83))
        const flare = span(t, 0, 0.21) * (1 - span(t, 0.66, 0.995))
        if (t >= 0.19 && !this.fired) {
          this.audio.cue('burn')
          this.fired = true
        }
        this.warning.position.set(X(burn), 0, Z(burn))
        this.warning.setEnabled(t < 0.67)
        this.effects.set(
          X(burn),
          Z(burn),
          flare * (0.93 + 0.07 * Math.sin(t * 45)),
          t >= 0.18 && t < 0.736,
        )
        coward.scaleBody(1 - fade, 1 - fade * fade)
        coward.plinth.scaling.setAll(1 - fade)
      }
    }
    for (const w of this.actors.values())
      if (w.crown.isEnabled()) {
        w.crown.position.copyFrom(w.body.position)
        w.crown.scaling.copyFrom(w.body.scaling)
        w.crown.rotation.copyFrom(w.body.rotation)
      }
  }
}
