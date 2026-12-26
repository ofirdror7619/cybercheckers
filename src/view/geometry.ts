import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Scene } from '@babylonjs/core/scene'
import { col, row } from '../game/rules.ts'

export const X = (square: number) => col(square) - 3.5
export const Z = (square: number) => 3.5 - row(square)
export const rgb = (color: string) => Color3.FromHexString('#' + color)
export const TAU = Math.PI * 2

export function texture(
  scene: Scene,
  name: string,
  size: number,
  draw: (g: CanvasRenderingContext2D) => void,
) {
  const t = new DynamicTexture(name, size, scene, true, Texture.TRILINEAR_SAMPLINGMODE)
  draw(t.getContext() as CanvasRenderingContext2D)
  t.update()
  t.anisotropicFilteringLevel = 8
  return t
}

export function flat(scene: Scene, name: string, color: string, map?: Texture) {
  const m = new StandardMaterial(name, scene)
  m.disableLighting = true
  m.emissiveColor = rgb(color)
  if (map) m.emissiveTexture = map
  return m
}

const lights = ['000000', '1cdfff', 'ff6209', 'bcfcff', 'ffcd67', 'ffffff', 'ff3820', '0a7aff']
export function metal(scene: Scene, name: string, metallic: number, roughness: number, glow = true) {
  const m = new PBRMaterial(name, scene)
  m.metallic = metallic
  m.roughness = roughness
  if (glow) {
    m.emissiveColor = Color3.White()
    m.emissiveTexture =
      scene.getTextureByName('diodes') ??
      texture(scene, 'diodes', 64, (g) => {
        lights.forEach((color, i) => {
          g.fillStyle = '#' + color
          g.fillRect(i * 8, 0, 8, 64)
        })
      })
    m.emissiveTexture.updateSamplingMode(Texture.NEAREST_SAMPLINGMODE)
    m.emissiveIntensity = 1.45
  }
  return m
}

type Point = [number, number, number]
type Ring = Point[]
const white = 'ffffff'

// Indexed, flat-shaded plates. Bake rigid components into one draw per rig or static batch.
export class Assembly {
  private positions: number[] = []
  private indices: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private weights: number[] = []
  private bones: number[] = []
  joint = -1
  lamp = 0
  mapped = false
  yaw = 0
  ox = 0
  oz = 0

  orient(angle = 0, x = 0, z = 0) {
    this.yaw = angle
    this.ox = x
    this.oz = z
  }

  private face(points: Ring, color: string, uv?: number[]) {
    const c = rgb(color).toLinearSpace()
    const base = this.positions.length / 3
    const cos = Math.cos(this.yaw),
      sin = Math.sin(this.yaw)
    points.forEach(([x, y, z], i) => {
      this.positions.push(this.ox + x * cos + z * sin, y, this.oz + z * cos - x * sin)
      this.colors.push(c.r, c.g, c.b, 1)
      if (this.joint >= 0) {
        this.bones.push(this.joint, 0, 0, 0)
        this.weights.push(1, 0, 0, 0)
      }
      if (uv) this.uv.push(uv[i * 2], uv[i * 2 + 1])
      else if (this.mapped) this.uv.push(x + 0.5, z + 0.5)
      else this.uv.push((this.lamp + 0.5) / 8, 0.5)
      if (i >= 2) this.indices.push(base, base + i - 1, base + i)
    })
  }

  private stack(rings: Ring[], color: string) {
    for (let l = 1; l < rings.length; l++) {
      const a = rings[l - 1],
        b = rings[l]
      for (let i = 0; i < a.length; i++) {
        const n = (i + 1) % a.length
        this.face([a[i], a[n], b[n], b[i]], color)
      }
    }
    this.face([...rings[0]].reverse(), color)
    this.face(rings.at(-1)!, color)
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    cut = 0,
    bevel = 0,
    taper = 1,
    shiftZ = 0,
  ) {
    const slice = (dy: number, s: number, inset: number, dz: number): Ring => {
      const a = (w * s) / 2 - inset,
        b = (d * s) / 2 - inset
      const k = Math.min(cut, a * 0.86, b * 0.86)
      const p =
        k > 0
          ? [
              [a, k - b],
              [a, b - k],
              [a - k, b],
              [k - a, b],
              [-a, b - k],
              [-a, k - b],
              [k - a, -b],
              [a - k, -b],
            ]
          : [
              [a, -b],
              [a, b],
              [-a, b],
              [-a, -b],
            ]
      return p.map(([u, v]) => [u + x, y + dy, v + z + dz])
    }
    const t = Math.min(bevel, h * 0.4, Math.min(w, d) * Math.min(taper, 1) * 0.38)
    const rings = [slice(-h / 2, taper, t, 0)]
    if (t) rings.push(slice(t - h / 2, taper, 0, 0), slice(h / 2 - t, 1, 0, shiftZ))
    rings.push(slice(h / 2, 1, t, shiftZ))
    this.stack(rings, color)
  }

  drum(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    color: string,
    sides = 12,
    scale = 1,
    depth = 1,
  ) {
    this.stack(
      [0, 1].map((top) =>
        Array.from({ length: sides }, (_, i): Point => {
          const u = (TAU * i) / sides,
            radius = top ? r : r * scale
          return [x + Math.cos(u) * radius, y + (top - 0.5) * h, z + Math.sin(u) * radius * depth]
        }),
      ),
      color,
    )
  }

  arc(
    x: number,
    y: number,
    z: number,
    r: number,
    width: number,
    color: string,
    start = 0,
    length = TAU,
    n = 48,
  ) {
    const pt = (i: number, rad: number): Point => [
      x + rad * Math.cos(start + (length * i) / n),
      y,
      z + rad * Math.sin(start + (length * i) / n),
    ]
    for (let i = 0; i < n; i++)
      this.face([pt(i, r - width), pt(i, r), pt(i + 1, r), pt(i + 1, r - width)], color)
  }

  decal(x: number, y: number, z: number, w: number, d: number, u = 0, v = 0, uw = 1, vh = 1) {
    this.face(
      [
        [x + w / 2, y, z - d / 2],
        [x + w / 2, y, z + d / 2],
        [x - w / 2, y, z + d / 2],
        [x - w / 2, y, z - d / 2],
      ],
      white,
      [u + uw, v, u + uw, v + vh, u, v + vh, u, v],
    )
  }

  build(name: string, scene: Scene, material: Material) {
    const mesh = new Mesh(name, scene)
    const v = new VertexData()
    v.positions = this.positions
    v.indices = this.indices
    v.colors = this.colors
    v.uvs = this.uv
    if (this.weights.length) {
      v.matricesIndices = this.bones
      v.matricesWeights = this.weights
    }
    const normals: number[] = []
    VertexData.ComputeNormals(this.positions, this.indices, normals)
    v.normals = normals
    v.applyToMesh(mesh)
    mesh.material = material
    mesh.isPickable = false
    return mesh
  }
}
