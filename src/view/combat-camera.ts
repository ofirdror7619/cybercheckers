import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Match } from '../game/match.ts'
import type { Scene } from '@babylonjs/core/scene'
import { X, Z } from './geometry.ts'

const key = 'cybercheckers.combatCamera'
function smooth(t: number) {
  const u = Math.min(1, Math.max(0, t))
  return u * u * u * (10 + u * (6 * u - 15))
}

// The strategic camera remains the source of truth, including during a resize.
// Only the second camera is animated, so every exit path restores the same orbit.
export class CombatCamera {
  enabled = true
  private scene: Scene
  private board: ArcRotateCamera
  private close: ArcRotateCamera
  private focus = Vector3.Zero()
  private revision = -1
  private angle = 0
  private elevation = 0
  private chain = false
  private royal = false
  constructor(scene: Scene, board: ArcRotateCamera) {
    this.scene = scene
    this.board = board
    this.close = new ArcRotateCamera('combat', 0, 1, 4, Vector3.Zero(), scene, false)
    this.close.minZ = 0.08
    this.close.maxZ = board.maxZ
    try {
      this.enabled = localStorage.getItem(key) !== 'off'
    } catch {
      /* Private storage. */
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled
    if (!enabled) this.restore()
    try {
      localStorage.setItem(key, enabled ? 'on' : 'off')
    } catch {
      /* Session only. */
    }
  }

  restore() {
    if (this.scene.activeCamera === this.close) this.scene.activeCamera = this.board
  }

  private stage(game: Match) {
    const action = game.action!
    const victim = action.victim!
    const x = X(victim),
      z = Z(victim)
    const dx = Math.sign(x - X(action.from)) * Math.SQRT1_2,
      dz = Math.sign(z - Z(action.from)) * Math.SQRT1_2
    this.chain = game.position.chain !== null || action.next.chain !== null
    this.royal = game.position.board[action.from]!.king
    this.focus.set(x - dx * 0.51, this.royal ? 0.87 : 0.745, z - dz * 0.51)
    let best = Infinity
    // Compare both sides of the attack axis and several small offsets. Penalize
    // intervening bodies, steep angles and long orbits through the opposite side.
    for (const s of [-1, 1])
      for (const bias of [0.36, 0.05, 0.58, -0.36, -0.63]) {
        const preferred = s > 0 ? -0.63 : 0.05
        const angle = Math.atan2(-dx * s, dz * s) + s * bias
        const delta = Math.atan2(Math.sin(angle - this.board.alpha), Math.cos(angle - this.board.alpha))
        const u = Math.cos(angle),
          v = Math.sin(angle)
        let lift = 0.409,
          blocked = 0
        game.position.board.forEach((p, i) => {
          if (!p || i === victim || i === action.from) return
          const a = X(i) - this.focus.x,
            b = Z(i) - this.focus.z
          const distance = a * u + b * v
          if (distance < 0.25 || distance > 4.3) return
          const offset = Math.abs(a * v - b * u)
          if (offset < 1.04) {
            const slope = ((p.king ? 1.52 : 1.25) - 0.59) / distance
            lift = Math.max(lift, Math.atan(slope))
            if (offset < 0.72) blocked += 0.3 / distance
          }
        })
        const score =
          Math.abs(delta) +
          Math.abs(bias - preferred) * 1.1 +
          Math.max(0, Math.abs(delta) - 1.25) * 3 +
          blocked +
          Math.max(0, lift - 0.46) * 2.7
        if (score < best) {
          this.angle = delta
          this.elevation = Math.min(0.79, lift)
          best = score
        }
      }
    this.revision = game.revision
  }

  update(game: Match) {
    if (!this.enabled || game.speed === 'reduced' || game.phase !== 'CAPTURE_ANIMATION') {
      this.restore()
      return
    }
    if (this.revision !== game.revision) this.stage(game)
    const t = game.progress
    const camera = this.close,
      home = this.board
    // Shorter, shallower pushes leave the full selection board visible between jumps.
    const quick = this.chain || game.speed === 'fast'
    const enter = smooth(t / (quick ? 0.25 : 0.32)),
      exit = smooth((t - 0.765) / 0.235)
    const weight = enter * (1 - exit)
    const aspect = this.scene.getEngine().getAspectRatio(home)
    const fullHeight = Math.max(this.royal ? 2.9 : 2.48, 3.24 / aspect)
    const distance = quick ? 6.12 : 4.2
    const fov = 2 * Math.atan((quick ? fullHeight * 1.63 : fullHeight) / (2 * distance))
    camera.alpha = home.alpha + this.angle * weight * (quick ? 0.72 : 1)
    camera.beta = home.beta + (Math.PI / 2 - this.elevation - home.beta) * weight
    camera.radius = home.radius * (distance / home.radius) ** weight
    camera.fov = home.fov + (fov - home.fov) * weight
    camera.target.copyFrom(this.focus).scaleInPlace(weight)
    const shock = Math.max(0, 1 - (t - 0.6) / 0.064)
    if (t >= 0.6 && shock > 0) {
      camera.target.y += 0.021 * shock * shock * Math.sin((t - 0.6) * 296)
      camera.alpha += 0.004 * shock * shock * Math.sin((t - 0.6) * 228)
    }
    camera.targetScreenOffset.y =
      (home.targetScreenOffset.y * (1 - weight) * camera.radius) / home.radius
    this.scene.activeCamera = camera
  }
}
