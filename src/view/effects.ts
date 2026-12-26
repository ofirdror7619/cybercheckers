import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem'
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import type { Side } from '../game/rules.ts'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Scene } from '@babylonjs/core/scene'
import { Assembly, flat, rgb, TAU, texture } from './geometry.ts'
import { HammerTrail } from './hammer-trail.ts'

export class Effects {
  readonly trail: HammerTrail
  private pulse: Mesh
  readonly flame: ParticleSystem
  readonly sparks: ParticleSystem
  readonly smoke: ParticleSystem
  readonly light: PointLight
  private halo
  private source = Vector3.Zero()
  private focus = Vector3.Zero()
  private systems: ParticleSystem[]
  reduced = false
  low = false

  constructor(scene: Scene) {
    this.trail = new HammerTrail(scene)
    const ring = new Assembly()
    ring.arc(0, 0, 0, 1, 0.035, 'ffffff', 0, TAU, 48)
    const plasma = flat(scene, 'discharge', '63ebff')
    plasma.alphaMode = Constants.ALPHA_ADD
    plasma.backFaceCulling = false
    plasma.disableDepthWrite = true
    this.pulse = ring.build('pressure front', scene, plasma)
    this.pulse.setEnabled(false)
    const soft = texture(scene, 'soft particles', 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 31)
      r.addColorStop(0, '#fff')
      r.addColorStop(0.3, '#ffffff96')
      r.addColorStop(1, '#ffffff00')
      g.fillStyle = r
      g.fillRect(0, 0, 64, 64)
    })
    const tongue = texture(scene, 'plasma', 128, (g) => {
      const f = g.createLinearGradient(0, 0, 0, 128)
      f.addColorStop(0, '#ff650000')
      f.addColorStop(0.46, '#ffb741c5')
      f.addColorStop(0.75, '#fffdddee')
      f.addColorStop(1, '#ff850000')
      g.beginPath()
      g.moveTo(55, 127)
      g.bezierCurveTo(1, 85, 71, 71, 41, 28)
      g.quadraticCurveTo(71, 39, 62, 57)
      g.bezierCurveTo(93, 32, 51, 26, 91, 0)
      g.bezierCurveTo(80, 48, 130, 79, 55, 127)
      g.fillStyle = f
      g.fill()
    })
    const make = (
      name: string,
      count: number,
      spread: number,
      speed: number,
      life: number,
      size: number,
    ) => {
      const p = new ParticleSystem(name, count, scene)
      p.particleTexture = soft
      p.emitter = this.source
      p.minEmitBox.set(-spread, 0, -spread)
      p.maxEmitBox.set(spread, 0.1, spread)
      p.direction1.set(-0.28, 1, -0.28)
      p.direction2.set(0.28, 1.5, 0.28)
      p.minEmitPower = speed
      p.maxEmitPower = speed * 1.6
      p.minLifeTime = life * 0.6
      p.maxLifeTime = life
      p.minSize = size * 0.45
      p.maxSize = size
      p.color1 = new Color4(1, 0.62, 0.08, 1)
      p.color2 = new Color4(1, 0.21, 0.01, 1)
      p.colorDead = new Color4(0.84, 0.05, 0, 0)
      p.blendMode = ParticleSystem.BLENDMODE_ADD
      p.updateSpeed = 1 / 60
      p.emitRate = 0
      p.start()
      return p
    }
    const sparks = (this.sparks = make('sparks', 150, 0.12, 1.69, 0.64, 0.115))
    sparks.direction1.set(-1.3, 0.4, -1.3)
    sparks.direction2.set(1.3, 1.9, 1.3)
    sparks.gravity.y = -6
    sparks.color1 = new Color4(2, 1.9, 1.2, 1)
    sparks.color2 = new Color4(2, 0.74, 0.13, 1)
    const flame = (this.flame = make('flames', 114, 0.33, 1.51, 0.56, 0.69))
    flame.particleTexture = tongue
    flame.color1 = new Color4(1, 0.39, 0.035, 0.86)
    flame.color2 = new Color4(1, 0.09, 0.012, 0.91)
    flame.colorDead = new Color4(0.87, 0.025, 0, 0)
    flame.minScaleY = 1.6
    flame.maxScaleY = 2.55
    flame.minAngularSpeed = -0.55
    flame.maxAngularSpeed = 0.55
    flame.addSizeGradient(0, 0.43).addSizeGradient(0.29, 0.77).addSizeGradient(1, 0.24)
    const smoke = (this.smoke = make('ash', 38, 0.24, 1.43, 1.04, 0.77))
    smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD
    smoke.color1 = new Color4(0.19, 0.175, 0.17, 0.88)
    smoke.color2 = new Color4(0.075, 0.086, 0.105, 0.7)
    smoke.colorDead = new Color4(0.16, 0.16, 0.17, 0)
    this.systems = [flame, sparks, smoke]
    const light = (this.light = new PointLight('heat', this.focus, scene))
    light.diffuse = rgb('ff6816')
    light.specular = rgb('ff3a03')
    light.range = 3.2
    light.intensity = 0
    const h = new Assembly()
    h.decal(0, 0.086, 0, 2.85, 2.85)
    const haze = flat(scene, 'glow', 'ff3906')
    haze.opacityTexture = soft
    haze.alphaMode = Constants.ALPHA_ADD
    haze.disableDepthWrite = true
    this.halo = h.build('flare', scene, haze)
    this.halo.setEnabled(false)
  }

  set(x: number, z: number, level: number, fire = false, burst = false) {
    this.source.set(x, fire ? 0.405 : 0.93, z)
    this.focus.set(x, 0.83, z)
    this.light.intensity = level * (this.reduced ? 0.47 : 1.12)
    this.halo.setEnabled(level > 0)
    this.halo.position.set(x, 0, z)
    this.halo.material!.alpha = Math.min(0.7, level)
    const rate = this.reduced ? 0.24 : this.low ? 0.56 : 1
    this.flame.emitRate = fire ? rate * 176 : 0
    this.smoke.emitRate = fire && !this.low ? rate * 35 : 0
    this.sparks.emitRate = fire ? rate * 96 : 0
    if (burst) this.sparks.manualEmitCount = Math.ceil(114 * rate)
  }

  stop(clear = false) {
    this.trail.clear()
    this.pulse.setEnabled(false)
    this.set(0, 0, 0)
    if (clear)
      for (const p of this.systems) {
        p.reset()
        p.manualEmitCount = -1
      }
  }

  contact(point: Vector3, t: number, hit: boolean, side: Side, unarmed = false) {
    const a = Math.min(1, Math.max(0, (t - 0.6) / 0.105))
    this.set(point.x, point.z, t >= 0.6 ? 1 - a : 0, false, hit)
    if (hit) {
      this.source.copyFrom(point)
      ;(this.pulse.material as StandardMaterial).emissiveColor = rgb(
        side === 'Amber' ? 'ff9125' : '63ebff',
      )
      this.pulse.position.copyFrom(point)
      this.pulse.rotation.set(0.54, 0, 0.45)
      this.sparks.manualEmitCount = this.reduced ? 16 : unarmed ? 24 : 58
    }
    this.pulse.setEnabled(!this.reduced && t >= 0.6 && a < 1)
    this.pulse.scaling.setAll(0.09 + Math.sqrt(a) * (unarmed ? 0.34 : 0.57))
    this.pulse.material!.alpha = (1 - a) ** 2
  }
}

export type Marker = 'hover' | 'focus' | 'step' | 'jump' | 'warning' | 'burn'

export function marker(scene: Scene, kind: Marker) {
  const a = new Assembly()
  const color = {
    hover: '93d6ed',
    focus: 'ffffff',
    step: '7cffff',
    jump: 'ffe576',
    warning: 'ffba3a',
    burn: 'ff5525',
  }[kind]
  const move = kind === 'step' || kind === 'jump'
  if (move) {
    a.drum(0, 0.024, 0, 0.102, 0.022, 'ffffff', 24)
    a.arc(0, 0.024, 0, 0.21, 0.022, 'ffffff')
  }
  for (let i = 0; i < 4; i++) {
    a.orient((i * TAU) / 4)
    if (kind === 'warning' || kind === 'burn') a.arc(0, 0.024, 0, 0.457, 0.034, 'ffffff', 0.08, 1.41, 12)
    else {
      a.box(0.372, 0.025, 0.455, 0.19, 0.016, 0.033, 'ffffff')
      a.box(0.455, 0.025, 0.372, 0.033, 0.016, 0.19, 'ffffff')
    }
  }
  return a.build(kind, scene, flat(scene, kind, color))
}
