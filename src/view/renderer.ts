import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent'
import '@babylonjs/core/Culling/ray'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer'
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture'
import '@babylonjs/core/Engines/Extensions/engine.rawTexture'
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Sound } from '../audio.ts'
import type { Match } from '../game/match.ts'
import { buildArena } from './arena.ts'
import { Director } from './director.ts'
import { CombatCamera } from './combat-camera.ts'
import { marker, type Marker } from './effects.ts'
import { rgb, TAU, X, Z } from './geometry.ts'

export type Quality = 'high' | 'balanced' | 'low'
const homeAlpha = -Math.PI / 2
const homeBeta = 0.71
const blinkPeriodMs = 900
// Wheel and pinch scale the fitted field of view at a fixed camera radius.
const closestZoom = 0.93
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

// Bright softboxes and a cool horizon reflected in the armor and beveled edges.
function lighting(scene: Scene) {
  const size = 64
  const data = Array.from({ length: 6 }, (_, face) => {
    const bytes = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = x / size,
          v = y / size
        let color = [7, 12, 20]
        if (face === 2) {
          color = [71, 89, 114]
          if ((u < 0.21 || u > 0.75) && v > 0.06 && v < 0.93) color = [245, 253, 255]
        } else if (face !== 3) {
          if (v < 0.4) color = [24, 38, 59]
          if (v > 0.29 && v < 0.37 && u < 0.8) color = [204, 231, 255]
          if (u > 0.2 && u < 0.245 && v < 0.75) color = face === 4 ? [255, 140, 60] : [52, 217, 255]
          if (v > 0.7 && v < 0.76) color = [53, 82, 112]
        }
        bytes.set([...color, 255], (y * size + x) * 4)
      }
    return bytes
  })
  scene.environmentTexture = new RawCubeTexture(
    scene,
    data,
    size,
    Engine.TEXTUREFORMAT_RGBA,
    Engine.TEXTURETYPE_UNSIGNED_BYTE,
    true,
  )
  scene.environmentIntensity = 0.63
}

export class Renderer {
  rotationEnabled = false
  onRotationChange?: () => void
  readonly engine: Engine
  readonly scene: Scene
  readonly director: Director
  readonly combat: CombatCamera
  private camera: ArcRotateCamera
  private shadow: ShadowGenerator
  private glow: GlowLayer
  private grid
  private markers = new Map<Marker, Mesh[]>()
  private destinationMs = 0
  private zoom = closestZoom
  private canvas: HTMLCanvasElement
  private quality: Quality = 'high'
  private active = -1
  private hover = -1
  private focus = -1

  constructor(canvas: HTMLCanvasElement, game: Match, audio: Sound) {
    this.canvas = canvas
    const engine = (this.engine = new Engine(canvas, true, {
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }))
    const scene = (this.scene = new Scene(engine))
    scene.clearColor = Color4.FromHexString('#060d17ff')
    scene.skipPointerMovePicking = true
    scene.skipPointerDownPicking = true
    scene.skipPointerUpPicking = true
    scene.fogMode = Scene.FOGMODE_LINEAR
    scene.fogStart = 21.8
    scene.fogEnd = 32
    scene.fogColor = rgb('040a12')
    lighting(scene)
    const camera = (this.camera = new ArcRotateCamera(
      'table',
      homeAlpha,
      homeBeta,
      17,
      Vector3.Zero(),
      scene,
    ))
    camera.minZ = 0.35
    camera.maxZ = 65
    camera.lowerBetaLimit = 0.31
    camera.upperBetaLimit = 0.935
    camera.lowerAlphaLimit = -Math.PI + 0.04
    camera.upperAlphaLimit = -0.04
    this.combat = new CombatCamera(scene, camera)
    const sky = new HemisphericLight('skylight', new Vector3(0.09, 1, -0.06), scene)
    sky.intensity = 0.55
    sky.diffuse = rgb('d3e6ff')
    sky.groundColor = rgb('35436b')
    const key = new DirectionalLight('key', new Vector3(0.43, -1, 0.34), scene)
    key.position.set(-5.16, 12, -4.08)
    key.intensity = 2.06
    key.shadowMinZ = 3
    key.shadowMaxZ = 25
    key.shadowFrustumSize = 12
    const rim = new DirectionalLight('edge', new Vector3(-0.43, -0.39, -0.68), scene)
    rim.diffuse = rgb('ffddb6')
    rim.intensity = 1.55
    const shadows = (this.shadow = new ShadowGenerator(2048, key))
    shadows.usePercentageCloserFiltering = true
    shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM
    shadows.bias = 0.0006
    shadows.normalBias = 0.015
    shadows.darkness = 0.13
    this.grid = buildArena(scene)
    shadows.addShadowCaster(scene.getMeshByName('embedded aggregate')!,false)
    this.director = new Director(scene, game, shadows, audio)
    this.glow = new GlowLayer('bloom', scene, { blurKernelSize: 24, mainTextureRatio: 0.5 })
    this.glow.intensity = 0.46
    for (const mesh of scene.meshes) {
      if (mesh.material?.getClassName() !== 'PBRMaterial') this.glow.addExcludedMesh(mesh as Mesh)
    }
    this.resize()
  }

  setQuality(q: Quality) {
    this.quality = q
    this.scene.shadowsEnabled = q !== 'low'
    this.glow.isEnabled = q === 'high'
    this.director.effects.low = q === 'low'
    const res = q === 'high' ? 2048 : 1024
    if (this.shadow.mapSize !== res) this.shadow.mapSize = res
    this.resize()
  }

  resize() {
    const pixelRatio = Math.min(
      window.devicePixelRatio,
      this.quality === 'high' ? 1.75 : this.quality === 'balanced' ? 1.25 : 1,
    )
    this.engine.setHardwareScalingLevel(1 / pixelRatio)
    this.engine.resize()
    this.fit()
  }

  private fit() {
    // Project the two extreme ranks, including the high hammer heads and lower rail.
    const cam = this.camera
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!h || !w) return
    const ratio = w / h
    const c = Math.cos(cam.beta),
      s = Math.sin(cam.beta),
      r = cam.radius
    const a = Math.abs(Math.cos(cam.alpha)),
      b = Math.abs(Math.sin(cam.alpha)),
      extent = (a + b) * 4.49
    const near = (extent * c + 0.39 * s) / (r - extent * s + 0.39 * c)
    const far = Math.max(
      (extent * c) / (r + extent * s),
      ((a + b) * 4 * c + 1.34 * s) / (r + (a + b) * 4 * s - 1.34 * c),
    )
    const width = Math.max(
      extent / (r - Math.abs(a - b) * 4.49 * s),
      (Math.abs(a - b) * 4.49) / (r - extent * s),
    )
    const landscape = w > h && h <= 650
    const compact = !landscape && (w < 920 || ratio < 1.35)
    const portrait = w <= 700 && w <= h
    const top = portrait
      ? Math.max(201 / h, 0.276)
      : compact
        ? 150 / h
        : landscape
          ? 58 / h
          : Math.min(0.168, 101 / h)
    const bottom = portrait ? 111 / h : compact ? 80 / h : landscape ? 49 / h : Math.min(0.12, 77 / h)
    const room = 1 - top - bottom
    const card = landscape
      ? Math.min(0.16 * w, 136)
      : Math.min(230, Math.max(148, Math.min(0.141 * w, 0.24 * h)))
    const margin = landscape ? 14 : clamp(w * 0.0275, 20, 62)
    const safeWidth = compact ? 0.956 : 1 - (2 * (card + margin + 7)) / w
    const f = Math.max((near + far) / (2 * room), width / (ratio * safeWidth))
    cam.fov = 2 * Math.atan(f * this.zoom)
    cam.targetScreenOffset.y = r * ((near - far) * 0.46 + (bottom - top) * f * this.zoom)
  }

  get rotated() {
    const { alpha, beta } = this.camera
    return Math.abs(alpha - homeAlpha) > 1e-6 || Math.abs(beta - homeBeta) > 1e-6
  }

  orbit(dx: number, dy: number) {
    if (!this.rotationEnabled) return
    const wasRotated = this.rotated
    const cam = this.camera
    cam.alpha = clamp(cam.alpha - dx * 0.005, cam.lowerAlphaLimit!, cam.upperAlphaLimit!)
    cam.beta = clamp(cam.beta - dy * 0.004, cam.lowerBetaLimit!, cam.upperBetaLimit!)
    this.fit()
    if (wasRotated !== this.rotated) this.onRotationChange?.()
  }
  scale(change: number) {
    this.zoom = clamp(this.zoom * change, closestZoom, 1.48)
    this.fit()
  }
  home() {
    this.rotationEnabled = false
    this.camera.alpha = homeAlpha
    this.camera.beta = homeBeta
    this.zoom = closestZoom
    this.fit()
    this.onRotationChange?.()
  }

  project(i: number) {
    const view = this.camera.viewport.toGlobal(this.canvas.clientWidth, this.canvas.clientHeight)
    const p = Vector3.Project(
      new Vector3(X(i), 0, Z(i)),
      Matrix.IdentityReadOnly,
      this.scene.getTransformMatrix(),
      view,
    )
    return [p.x, p.y]
  }

  pick(x: number, y: number, game: Match) {
    const p = this.scene.pick(x, y, (m) => m === this.grid).pickedPoint
    let i = -1
    if (p) {
      const c = Math.floor(p.x + 4),
        r = Math.floor(4 - p.z)
      if (c >= 0 && c < 8 && r >= 0 && r < 8) i = c + r * 8
    }
    if (game.choices.some((m) => m.to === i)) return i
    if (game.position.board[i]?.side === game.position.side) return i
    const hit = this.scene.pick(
      x,
      y,
      (m) => m.isEnabled() && m.isPickable && m.metadata?.square !== undefined,
    )
    return (hit.pickedMesh?.metadata?.square as number | undefined) ?? i
  }

  cursor(square = -1, keyboard = false) {
    this.hover = keyboard ? -1 : square
    this.focus = keyboard ? square : -1
    this.active = -1
  }

  private mark(game: Match) {
    for (const meshes of this.markers.values()) for (const mesh of meshes) mesh.setEnabled(false)
    const show = (kind: Marker, i: number) => {
      let pool = this.markers.get(kind)
      if (!pool) this.markers.set(kind, (pool = []))
      let m = pool.find((x) => !x.isEnabled())
      if (!m) {
        m = pool.length ? pool[0].clone(kind, null, true) : marker(this.scene, kind)
        pool.push(m)
      }
      m.setEnabled(true)
      m.position.set(X(i), 0, Z(i))
    }
    if (!game.locked) {
      if (this.focus >= 0) show('focus', this.focus)
      else if (this.hover >= 0) show('hover', this.hover)
      for (const i of game.position.chain === null ? game.position.threats : [game.position.chain]) {
        if (i !== game.selected) show('warning', i)
      }
      for (const move of game.choices) show(move.victim === null ? 'step' : 'jump', move.to)
    }
    this.active = game.revision
  }

  paint(game: Match, ms: number) {
    if (this.active !== game.revision) this.mark(game)
    if (game.locked || game.selected === null) {
      this.destinationMs = 0
    } else {
      // Each pool shares one material. Keep every landing visible and clickable
      // through the dim phase, including during a forced continuation.
      const reduced = game.speed === 'reduced'
      this.destinationMs = reduced ? 0 : (this.destinationMs + ms) % blinkPeriodMs
      const wave = Math.cos((TAU * this.destinationMs) / blinkPeriodMs)
      const alpha = reduced ? 1 : clamp(0.61 + 0.6 * wave, 0.23, 0.99)
      const steps = this.markers.get('step')?.[0].material
      const jumps = this.markers.get('jump')?.[0].material
      if (steps) steps.alpha = alpha
      if (jumps) jumps.alpha = alpha
    }
    this.director.frame(game, ms)
    this.combat.update(game)
    this.scene.render()
  }
  dispose() {
    this.scene.dispose()
    this.engine.dispose()
  }
}
