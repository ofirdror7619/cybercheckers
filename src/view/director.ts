import type { Scene } from '@babylonjs/core/scene'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import type { Match } from '../game/match.ts'
import type { Side } from '../game/rules.ts'
import { IdleClock } from './idle.ts'
import { ringMaterial } from './rings.ts'
import { forge } from './armor.ts'
import { floorTime } from './warrior-pose.ts'
import { Warrior, baseplate } from './warrior.ts'
import { BattleDamage } from './damage.ts'
import { Effects, marker } from './effects.ts'
import { metal, X, Z, TAU } from './geometry.ts'
import type { Sound } from '../audio.ts'

const span = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)))
const ease = (t: number) => t * t * (3 - 2 * t)
const heading = (side: Side) => (side === 'Cyan' ? 0.31 : Math.PI + 0.31)

type CombatStyle = 'fists' | 'hammers'
const styleKey = 'cybercheckers.combatStyle'
// Give the grunt about 200 ms to sound before the glove connects at 60%.
const gruntTime = { cinematic: 0.47, fast: 0.34, reduced: 0.1 }

export class Director {
  private style: CombatStyle = 'fists'
  private equip: (hammer: boolean) => void
  readonly actors = new Map<number, Warrior>()
  readonly effects: Effects
  readonly damage: BattleDamage
  private warning
  private idleBase
  private playableBase
  private selectedBase
  private idleClock = new IdleClock()
  private cast: Warrior[] = []
  private ringSeconds = 0
  private previousPosition?: Match['position']
  private revision = -1
  private impact = false
  private grunted = false
  private swung = false
  private landed = false
  private contact = Vector3.Zero()
  private lean = Quaternion.Identity()
  private facing = Quaternion.Identity()
  private pivot = Vector3.Zero()
  private grounded = false
  private fired = false
  private steps = 0
  private time = 0
  private audio: Sound

  constructor(scene: Scene, game: Match, shadows: ShadowGenerator, audio: Sound) {
    this.audio = audio
    const alloy = metal(scene, 'armored alloy', 0.48, 0.33)
    this.idleBase = ringMaterial(scene, 'idle')
    this.playableBase = ringMaterial(scene, 'playable')
    this.selectedBase = ringMaterial(scene, 'selected')
    const armor = forge(scene)
    this.equip = armor.equip
    try {
      if (localStorage.getItem(styleKey) === 'hammers') this.style = 'hammers'
    } catch {
      // Use the default if browser storage is unavailable.
    }
    if (this.style === 'fists') this.equip(false)
    const crown = baseplate(scene, 'Cyan', alloy, true)
    for (const faction of ['Cyan', 'Amber'] as const) {
      const foot = baseplate(scene, faction, this.idleBase)
      for (const piece of game.position.board)
        if (piece?.side === faction) {
          const w = new Warrior(scene, piece.id, armor.model, armor[faction], foot, crown, faction)
          w.unarmed = this.style === 'fists'
          this.actors.set(piece.id, w)
          this.cast.push(w)
          shadows.addShadowCaster(w.body, false)
        }
      foot.dispose()
    }
    armor.model.dispose()
    crown.dispose()
    this.effects = new Effects(scene)
    this.damage = new BattleDamage(scene)
    this.warning = marker(scene, 'burn')
    this.warning.setEnabled(false)
  }

  get combatStyle() {
    return this.style
  }

  setCombatStyle(style: CombatStyle) {
    if (this.style === style) return
    this.style = style
    this.equip(style === 'hammers')
    for (const w of this.cast) w.unarmed = style === 'fists'
    this.revision = -1
    try {
      localStorage.setItem(styleKey, style)
    } catch {
      // Keep the choice for the current session.
    }
  }

  private align(game: Match) {
    this.revision = game.revision
    // The final frame still belongs to the same action. Keep its one-shot cues latched.
    if (game.phase === 'TURN_RESOLUTION') return
    if (this.previousPosition !== game.position && !game.last) {
      this.ringSeconds = 0
      this.idleClock.reset()
      for (const w of this.cast) w.idle.reset()
    }
    this.previousPosition = game.position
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
    })
    this.warning.setEnabled(false)
    this.effects.stop(!game.action)
    if (game.phase === 'PROMOTION_ANIMATION') this.audio.cue('crown')
    this.grounded = this.impact = false
    this.grunted = this.swung = this.landed = false
    this.fired = false
    this.steps = 0
  }

  frame(game: Match, ms: number) {
    const changed =
      game.revision !== this.revision || this.effects.reduced !== (game.speed === 'reduced')
    if (game.revision !== this.revision) this.align(game)
    const reduced = (this.effects.reduced = game.speed === 'reduced')
    // Both rotations wrap together at 40 seconds. Selection and chain input
    // keep the same phase, while every locked stage freezes the clock.
    if (!game.locked) {
      this.ringSeconds = (this.ringSeconds + ms / 1000) % 40
      this.playableBase.setFloat('seconds', this.ringSeconds)
      this.selectedBase.setFloat('seconds', this.ringSeconds)
    }
    this.time += ms * 0.002
    this.damage.sync(game, this.time, this.effects.low)
    const act = game.action
    const promoting = game.promoting
    const clock = this.idleClock
    clock.time += ms / 1000
    for (let index = 0; index < this.cast.length; index++) {
      const w = this.cast[index]
      if (!w.body.isEnabled()) {
        if (w.idle.action >= 0) w.idle.update(clock, false, true, false, true, true)
        continue
      }
      const i = w.body.metadata.square
      const mover = !!act && i === (promoting ? act.to : act.from)
      const involved = mover || i === act?.victim || i === act?.burn
      const sample = w.idle.update(clock, game.selected === i, involved, !game.locked, reduced, changed)
      if (mover) {
        if (!promoting) continue
        w.setKing(true, ease(game.progress))
      }
      if (sample) {
        const defend = i === act?.victim && w.unarmed ? ease(span(game.progress, 0.31, 0.565)) : 0
        w.pose(0, -1, false, w.idle, 1, defend)
      }
    }
    if (act && !promoting) {
      const p = game.position
      const at = (i: number) => this.actors.get(p.board[i]!.id)!
      const { from, to, victim, burn } = act
      const attacker = at(from)
      const t = game.progress
      const capture = victim !== null
      const burning =
        burn !== null && (game.phase === 'BURN_ANIMATION' || game.phase === 'TURN_RESOLUTION')
      const ground = capture && act.next.chain === null
      const unarmed = attacker.unarmed
      const strikeFloor = !unarmed && ground && !this.grounded && this.impact && t >= floorTime && t < 1
      const walk = burning ? 1 : strikeFloor ? floorTime : t
      const approachEnd = 0.22
      const landStart = 0.8
      const stride = capture ? span(walk, 0, approachEnd) + span(walk, landStart, 1) : walk
      const step = Math.floor(stride * 2.35)
      if (step > this.steps && !burning && !reduced) this.audio.cue('step')
      this.steps = step
      const dx = X(to) - X(from),
        dz = Z(to) - Z(from)
      // Stop at contact distance even on a long diagonal capture.
      const reach = unarmed ? 0.65 : p.board[from]!.king ? 0.835 : 0.72
      const approach = capture ? (Math.abs(X(victim) - X(from)) - reach) / Math.abs(dx) : 0
      const travel = capture
        ? approach * ease(span(walk, 0, approachEnd)) + (1 - approach) * ease(span(walk, landStart, 1))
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
      const hit = capture && t >= 0.6 && !this.impact
      attacker.pose(
        reduced ? 0 : Math.sin(stride * TAU),
        capture ? (hit ? 0.6 : walk) : -1,
        ground,
        attacker.idle,
        capture && unarmed ? (p.board[victim]!.king ? 1.15 : 1) / attacker.body.scaling.y : 1,
      )
      if (capture) {
        const victimBody = at(victim)
        if (!unarmed) this.effects.trail.update(attacker, t, !reduced)
        if (unarmed && !this.grunted && t >= gruntTime[game.speed]) {
          this.grunted = true
          this.audio.cue('grunt')
        }
        if (t >= 0.505 && !this.swung) {
          this.swung = true
          if (!reduced) this.audio.cue('swing')
        }
        if (hit) {
          this.impact = true

          const rig = attacker.body.skeleton!
          if (unarmed) {
            rig.computeAbsoluteMatrices(true)
            attacker.body.computeWorldMatrix(true)
          }
          rig.bones[unarmed ? 10 : 4].getAbsolutePositionFromLocalToRef(
            unarmed ? this.pivot.set(-0.03, 0, 0) : this.pivot.set(0, 0.652, -0.195),
            attacker.body,
            this.contact,
          )
          this.audio.cue(unarmed ? 'punch' : 'strike')
        }
        this.effects.contact(this.contact, t, hit, attacker.side, unarmed)
        if (strikeFloor) {
          this.grounded = true
          attacker.body.skeleton!.bones[4].getAbsolutePositionFromLocalToRef(
            this.pivot.set(0.093, 0.729, -0.182),
            attacker.body,
            this.contact,
          )
          // Gate the decal on physical contact. A skipped or interrupted
          // swing cannot leave a mark from a raised hammer.
          if (Math.abs(this.contact.y) < 0.002) this.damage.impact(this.contact, reduced)
        }
        // Start the fall after the held impact pose. The impact tangent carries
        // the defender off the landing line before the attacker's recovery step.
        const fall = hit ? 0 : span(t, 0.65, 0.777)
        const impulse = ease(span(fall, 0, 0.18))
        // The glove, recoil, pulse, camera impulse and thump share the hit frame.
        const recoil =
          unarmed && this.impact ? (0.023 + 0.12 * ease(span(t, 0.6, 0.65))) * (1 - impulse) : 0
        const tilt = recoil + 0.215 * impulse + 1.335 * fall ** 1.68
        const fade = ease(span(t, 0.792, 0.86))
        const axis = Math.atan2(dx, dz)
        const direction = axis + 0.99
        const initial = heading(p.board[victim]!.side)
        const turnToFace = axis + Math.PI + 0.04 - initial
        const yaw =
          initial + ease(span(t, 0, 0.24)) * Math.atan2(Math.sin(turnToFace), Math.cos(turnToFace))
        const distance = 0.1 * impulse + 0.15 * ease(fall)
        const retreat = recoil * 0.36 + 0.14 * impulse
        Quaternion.RotationAxisToRef(
          this.pivot.set(Math.cos(direction), 0, -Math.sin(direction)),
          tilt,
          this.lean,
        )
        Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, this.facing)
        this.lean.multiplyInPlace(this.facing).toEulerAnglesToRef(victimBody.body.rotation)
        victimBody.body.position.set(
          X(victim) + Math.sin(direction) * distance + Math.sin(axis) * retreat,
          0.28 * Math.sin(tilt) * (1 - fade),
          Z(victim) + Math.cos(direction) * distance + Math.cos(axis) * retreat,
        )
        victimBody.scaleBody(1 - fade)
        victimBody.plinth.scaling.setAll(1 - ease(span(t, 0.668, 0.755)))
        if (!this.landed && fall >= 1) {
          this.landed = true
          this.audio.cue('fall')
          if (unarmed && ground) this.damage.impact(victimBody.body.position, reduced)
        }
      }
      if (burning) {
        const coward = burn === to ? attacker : at(burn)
        const fade = ease(span(t, 0.54, 0.83))
        const flare = span(t, 0, 0.21) * (1 - span(t, 0.66, 0.995))
        if (t >= 0.19 && !this.fired) {
          this.audio.cue('burn', game.speed)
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
