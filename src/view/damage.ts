import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import type { Scene } from '@babylonjs/core/scene'
import type { Match } from '../game/match.ts'
import { flat, texture, X, Z } from './geometry.ts'

// Every mark costs one eliminated piece. A match starts with 24 pieces.
// Keep one indexed mesh and one atlas for the entire match.
const capacity = 24
export class BattleDamage {
  private marks: Mesh
  private vertices = new Float32Array(12 * capacity)
  private uv = new Float32Array(8 * capacity)
  private chips: ParticleSystem
  private dust: ParticleSystem
  private ash: ParticleSystem
  private embers: ParticleSystem
  private steam: ParticleSystem
  private count = 0
  private previous?: Match['position']
  private scorched = new WeakSet<NonNullable<Match['action']>>()
  readonly counts = { impacts: 0, burns: 0 }

  constructor(scene: Scene) {
    const data = new VertexData()
    data.positions = this.vertices
    data.uvs = this.uv
    data.indices = []
    for (let i = 0; i < capacity * 4; i += 4) data.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    const marks = (this.marks = new Mesh('match wear', scene))
    data.applyToMesh(marks, true)
    const atlas = new Texture('/arena/marks.webp', scene)
    atlas.hasAlpha = true
    const m = flat(scene, 'contact marks', '000000', atlas)
    m.opacityTexture = atlas
    m.disableDepthWrite = true
    m.backFaceCulling = false
    marks.material = m
    marks.isPickable = false
    marks.alwaysSelectAsActiveMesh = true
    marks.setEnabled(false)

    const soft = texture(scene, 'dust cloud', 64, (g) => {
      const halo = g.createRadialGradient(31, 31, 0, 32, 32, 32)
      halo.addColorStop(0, 'white')
      halo.addColorStop(0.5, '#ffffff64')
      halo.addColorStop(1, '#ffffff00')
      g.fillStyle = halo
      g.fillRect(0, 0, 64, 64)
    })
    function pool(
      name: string,
      n: number,
      diameter: number,
      life: number,
      speed: number,
      color: Color4,
    ) {
      const p = new ParticleSystem(name, n, scene)
      p.particleTexture = soft
      p.emitter = new Vector3()
      p.minEmitBox.set(-0.07, 0, -0.07)
      p.maxEmitBox.set(0.07, 0.022, 0.07)
      p.direction1.set(-0.85, 0.42, -0.85)
      p.direction2.set(0.85, 1.48, 0.85)
      p.minEmitPower = speed * 0.52
      p.maxEmitPower = speed
      p.minSize = diameter * 0.37
      p.maxSize = diameter
      p.minLifeTime = life * 0.51
      p.maxLifeTime = life
      p.blendMode = ParticleSystem.BLENDMODE_STANDARD
      p.color1 = color
      p.color2 = new Color4(color.r * 0.72, color.g * 0.7, color.b * 0.68, color.a * 0.79)
      p.colorDead = new Color4(0.33, 0.32, 0.3, 0)
      p.emitRate = 0
      p.updateSpeed = 1 / 60
      p.start()
      return p
    }
    const chips = (this.chips = pool(
      'flying grit',
      20,
      0.064,
      0.46,
      1.6,
      new Color4(0.74, 0.69, 0.64, 1),
    ))
    chips.particleTexture = texture(scene, 'gravel flakes', 32, (g) => {
      g.fillStyle = '#aaa'
      g.beginPath()
      g.moveTo(2, 9)
      g.lineTo(22, 4)
      g.lineTo(29, 22)
      g.lineTo(12, 25)
      g.fill()
      g.fillStyle = 'white'
      g.beginPath()
      g.moveTo(2, 9)
      g.lineTo(22, 4)
      g.lineTo(15, 16)
      g.fill()
    })
    chips.gravity.y = -8
    chips.maxAngularSpeed = 14
    this.dust = pool('impact dust', 28, 0.37, 0.64, 0.54, new Color4(0.84, 0.79, 0.72, 0.55))
    this.ash = pool('last smoke', 12, 0.5, 1.38, 0.42, new Color4(0.33, 0.33, 0.36, 0.5))
    this.embers = pool('cooling embers', 26, 0.048, 0.98, 0.86, new Color4(2, 0.54, 0.1, 1))
    this.embers.gravity.y = -2.7
    this.embers.blendMode = ParticleSystem.BLENDMODE_ADD
    const steam = (this.steam = pool(
      'vent haze',
      24,
      1.92,
      5.6,
      0.22,
      new Color4(0.67, 0.76, 0.88, 0.17),
    ))
    steam.minEmitBox.set(-0.21, 0, -4.25)
    steam.maxEmitBox.set(0.21, 0.18, 4.25)
    steam.direction1.set(-0.47, 0.8, -0.18)
    steam.direction2.set(0.65, 1.32, 0.42)
    steam.addSizeGradient(0, 0.43).addSizeGradient(1, 1.52)
  }

  sync(game: Match, clock: number, low: boolean) {
    // Reset creates a fresh position and clears the previous action. Selecting,
    // changing cameras and continuing a capture keep the same damage layer.
    if (game.position !== this.previous) {
      if (!game.last) {
        this.count = this.counts.burns = this.counts.impacts = 0
        this.scorched = new WeakSet()
        this.vertices.fill(0)
        this.marks.setEnabled(false)
        for (const p of [this.chips, this.dust, this.ash, this.embers, this.steam]) p.reset()
      }
      this.previous = game.position
    }
    // Resolve the previous burn first if the next action began between frames.
    if (game.last && game.last.burn !== null && !this.scorched.has(game.last))
      this.burn(game.last, false, false)
    const a = game.action
    if (a && a.burn !== null && game.phase === 'BURN_ANIMATION' && game.progress >= 0.72)
      this.burn(a, true, game.speed === 'reduced')

    const vent = this.steam
    ;(vent.emitter as Vector3).set(Math.sin(clock * 0.72) > 0 ? -5.55 : 5.55, -0.22, 0)
    vent.emitRate = low || game.speed === 'reduced' ? 0 : Math.sin(clock * 1.4) > 0.02 ? 4 : 1
  }

  private puff(pool: ParticleSystem, x: number, z: number, count: number) {
    ;(pool.emitter as Vector3).set(x, 0.043, z)
    pool.manualEmitCount = count
  }
  private burn(action: NonNullable<Match['action']>, live: boolean, reduced: boolean) {
    if (this.scorched.has(action)) return
    this.scorched.add(action)
    const x = X(action.burn!),
      z = Z(action.burn!)
    this.place(x, z, 1.13, true)
    if (live) {
      this.puff(this.ash, x, z, reduced ? 3 : 10)
      this.puff(this.embers, x, z, reduced ? 4 : 19)
    }
  }
  impact(point: Vector3, reduced: boolean) {
    const { x, z } = point
    if (Math.max(Math.abs(x), Math.abs(z)) >= 4) return
    this.place(x, z, 0.86, false)
    this.puff(this.chips, x, z, reduced ? 3 : 11)
    this.puff(this.dust, x, z, reduced ? 4 : 19)
  }
  private place(x: number, z: number, width: number, char: boolean) {
    if (this.count >= capacity) return
    const index = this.count++
    const angle = Math.abs(x * 31 + z * 73 + index * 2.4)
    const u = Math.cos(angle) * width,
      v = Math.sin(angle) * width
    const column = (char ? this.counts.burns++ : this.counts.impacts++) % 2
    for (let j = 0; j < 4; j++) {
      const a = j === 0 || j === 3 ? 0.5 : -0.5,
        b = j < 2 ? 0.5 : -0.5
      const i = index * 4 + j
      this.vertices[i * 3] = x + a * u - b * v
      this.vertices[i * 3 + 1] = 0.003
      this.vertices[i * 3 + 2] = z + a * v + b * u
      this.uv[i * 2] = (column + 0.5 + a) * 0.5
      this.uv[i * 2 + 1] = ((char ? 0 : 1) + 0.5 + b) * 0.5
    }
    this.marks.updateVerticesData('position', this.vertices)
    this.marks.updateVerticesData('uv', this.uv)
    this.marks.setEnabled(true)
  }
}
