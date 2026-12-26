import type { Scene } from '@babylonjs/core/scene'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { Constants } from '@babylonjs/core/Engines/constants'
import { Assembly, flat, metal, TAU, texture, X, Z } from './geometry.ts'

function surface(scene: Scene, name: string, linear = false) {
  const map = new Texture('/arena/' + name + '.webp', scene)
  map.gammaSpace = !linear
  map.anisotropicFilteringLevel = 4
  return map
}

// UV1 already points at the LED palette. Project a second channel across the
// assembled structure so scratches run continuously over the rail segments.
function wear(mesh: Mesh) {
  const points = mesh.getVerticesData('position')!
  const uv = new Float32Array((points.length * 2) / 3)
  for (let i = 0; i < points.length; i += 3) {
    uv[(i / 3) * 2] = (points[i] + points[i + 1] * 0.67) * 0.85
    uv[(i / 3) * 2 + 1] = (points[i + 2] + points[i + 1] * 0.37) * 0.85
  }
  mesh.setVerticesData('uv2', uv, false, 2)
  const m = mesh.material as PBRMaterial
  const scene = mesh.getScene()
  const map =
    scene.getTextureByName('weathered steel') ??
    texture(scene, 'weathered steel', 512, (g) => {
      let seed = 317
      const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296
      g.fillStyle = '#acb4bf'
      g.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 12000; i++) {
        g.fillStyle = rand() < 0.5 ? '#090c1134' : '#fff8df2f'
        g.fillRect(rand() * 512, rand() * 512, rand() * 60, rand() * 1.35)
      }
      for (let i = 0; i < 1150; i++) {
        const x = rand() * 512,
          y = rand() * 512
        g.strokeStyle = rand() < 0.44 ? '#ffbb6699' : '#ffffffaa'
        g.lineWidth = 0.4 + rand() * 1.75
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + rand() * 24, y + rand() * 21 - 9)
        g.stroke()
      }
    })
  map.coordinatesIndex = 1
  m.albedoTexture = map
  m.emissiveIntensity = 1.73
}

function deck(scene: Scene) {
  const a = new Assembly()
  a.drum(0, -1.06, 0, 28, 0.3, '0d1521', 96)
  a.drum(0, -0.84, 0, 6.35, 0.42, '111a27', 96)
  for (let i = 0; i < 64; i++) {
    const angle = (i * TAU) / 64
    a.orient(angle)
    const tone = i % 4 === 0 ? '364350' : i % 2 ? '26323f' : '202835'
    a.box(0, -0.688, 5.9, 0.55, 0.22, 1.75, tone, 0.046, 0.024)
    a.box(0, -0.69, 7.7, 0.685, 0.29, 1.66, tone, 0.06, 0.028)
    a.box(0, -0.52, 7.55, 0.56, 0.06, 1.13, '18212b', 0.04, 0.016)
    a.box(0, -0.5, 10.85, 0.85, 0.6, 3.75, '192537', 0.1, 0.045)
    a.box(0, -0.18, 10.85, 0.72, 0.08, 3.55, tone, 0.08, 0.03)
    for (let j = 0; j < 7; j++) a.box(0, -0.57, 5.61 + j * 0.109, 0.4, 0.015, 0.052, '0c131d')
    for (let j = 0; j < 3; j++) a.box(0, -0.485, 7.34 + j * 0.17, 0.44, 0.03, 0.055, '060c13')
    const near = Math.cos(angle) < 0
    if (i % 8 === 3 || i % 8 === 4) {
      a.box(0, -0.05, 8.68, 0.75, 1.12, 0.5, '263545', 0.07, 0.03)
      a.lamp = near ? 1 : 2
      a.box(0, 0.49, 8.68, 0.51, 0.055, 0.078, '010407')
      a.lamp = 0
    }
    if (i % 4 !== 3) {
      a.lamp = near ? 1 : 2
      a.box(0, -0.552, 6.48, 0.6, 0.038, 0.025, '03080a')
      a.lamp = 0
    }
    if (i % 4 === 0) {
      a.box(0, -0.14, 11, 0.42, 0.08, 3.77, '0d1018', 0.08)
      a.lamp = near ? 7 : 2
      a.box(0, -0.09, 11, 0.034, 0.03, 3.02, '010203')
      a.lamp = 0
    }
    a.box(0, -0.6, 14, 1.24, 1, 2.2, '0c1623', 0.14, 0.04)
  }
  a.orient()
  for (const r of [5.08, 5.14, 6.25, 6.66, 6.73, 8.57, 8.66, 8.84, 12.5]) {
    a.arc(0, -0.45, 0, r, 0.04, '425060', 0, TAU, 144)
  }
  for (let i = 0; i < 36; i++) {
    a.lamp = i >= 18 ? 1 : 2
    if (i % 3 !== 0) a.arc(0, -0.44, 0, 6.69, 0.016, '030508', (i * TAU) / 36, 0.162, 6)
    a.lamp = 0
  }
  const floor = a.build('arena', scene, metal(scene, 'arena metal', 0.6, 0.55))
  wear(floor)
  floor.freezeWorldMatrix()

  // Indirect pools of colored light around the rim and the guard rails.
  const map = texture(scene, 'falloff', 128, (g) => {
    const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, '#ffffff')
    gradient.addColorStop(0.4, '#ffffff6b')
    gradient.addColorStop(1, '#ffffff00')
    g.fillStyle = gradient
    g.fillRect(0, 0, 128, 128)
  })
  for (const side of [-1, 1]) {
    const aura = new Assembly()
    const m = flat(scene, 'spill', side === 1 ? 'ff6412' : '008dff')
    m.opacityTexture = map
    m.alphaMode = Constants.ALPHA_ADD
    m.alpha = 0.36
    m.disableDepthWrite = true
    for (let i = 0; i < 18; i++) {
      aura.orient((side === 1 ? 0 : Math.PI) + (Math.PI * (i - 8.5)) / 18)
      aura.decal(0, -0.37, 6.49, 1.91, 2.6)
    }
    aura.orient()
    aura.decal(0, -0.39, 4.63 * side, 12, 2.4)
    aura.build('rail glow', scene, m).freezeWorldMatrix()
  }
}

function frame(scene: Scene) {
  const a = new Assembly()
  a.box(0, -0.42, 0, 8.94, 0.31, 8.94, '1e2935', 0.32, 0.055)
  a.box(0, -0.205, 0, 8.76, 0.3, 8.76, '070d16', 0.18, 0.045)
  a.box(0, -0.115, 0, 8.1, 0.15, 8.1, '0d1821', 0.034, 0.015)
  const letters = new Assembly()
  const atlas = texture(scene, 'coordinates', 512, (g) => {
    g.fillStyle = '#e7f2ff'
    g.font = 'bold 82px Arial'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    ;[...'ABCDEFGH12345678'].forEach((letter, i) =>
      g.fillText(letter, 64 + (i % 4) * 128, 67 + Math.floor(i / 4) * 128),
    )
  })
  for (let edge = 0; edge < 4; edge++) {
    const angle = (edge * Math.PI) / 2
    a.orient(angle)
    const lamp = edge === 0 ? 1 : 2
    a.box(0, -0.085, -4.205, 8.52, 0.19, 0.348, '384454', 0.067, 0.038)
    a.box(0, -0.08, -4.04, 8.03, 0.15, 0.047, '92a5af', 0.008, 0.007)
    a.box(0, -0.105, -4.382, 8.19, 0.112, 0.079, '65707c', 0.015, 0.015)
    a.box(0, -0.17, -4.37, 8.26, 0.097, 0.062, '020307')
    for (let i = 0; i < 8; i++) {
      const v = i - 3.5
      const index = [i, 15 - i, 7 - i, 8 + i][edge]
      letters.orient(
        0,
        v * Math.cos(angle) - 4.19 * Math.sin(angle),
        -4.19 * Math.cos(angle) - v * Math.sin(angle),
      )
      letters.decal(
        0,
        0.016,
        0,
        0.247,
        0.259,
        (index % 4) / 4,
        0.75 - Math.floor(index / 4) / 4,
        0.25,
        0.25,
      )
      a.box(v, -0.09, -4.39, 0.957, 0.06, 0.106, '162233', 0.02, 0.01)
      a.lamp = edge % 2 ? ((edge === 1 ? i < 4 : i >= 4) ? 2 : 1) : lamp
      a.box(v, -0.066, -4.425, 0.67, 0.032, 0.064, '030810')
      a.box(v, -0.221, -4.384, 0.9, 0.044, 0.04, '07090c')
      a.lamp = 0
      for (const x of [-0.437, 0.437]) a.box(v + x, 0.012, -4.19, 0.016, 0.008, 0.113, '0b1117')
    }
    for (const s of [-1, 1]) {
      a.box(4.19 * s, -0.102, -4.19, 0.43, 0.274, 0.43, '475362', 0.086, 0.038)
      a.drum(4.19 * s, 0.038, -4.19, 0.116, 0.014, '0d1420', 8)
      a.drum(4.19 * s, 0.052, -4.19, 0.079, 0.027, '8598a6', 6)
      a.drum(4.19 * s, 0.069, -4.19, 0.035, 0.012, '151e23', 6)
    }
    for (let i = -1; i <= 1; i++) {
      a.box(i * 2.9, -0.316, -4.39, 1.06, 0.303, 0.22, '232e3a', 0.05, 0.025)
      a.box(i * 2.9, -0.32, -4.508, 0.89, 0.17, 0.025, '0a0d15', 0.01, 0.008)
      for (let j = -4; j <= 4; j++) {
        a.box(i * 2.9 + j * 0.094, -0.32, -4.526, 0.042, 0.128, 0.035, '485360')
      }
    }
  }
  const frame = a.build('titanium rail', scene, metal(scene, 'rails', 0.43, 0.4))
  wear(frame)
  frame.freezeWorldMatrix()
  atlas.hasAlpha = true
  const ink = flat(scene, 'coordinate ink', 'a4bed3')
  ink.diffuseTexture = atlas
  ink.useAlphaFromDiffuseTexture = true
  letters.build('notation', scene, ink).freezeWorldMatrix()
}

export function buildArena(scene: Scene) {
  deck(scene)
  frame(scene)
  const tile = new Assembly()
  tile.mapped = true
  for (let i = 0; i < 64; i++) tile.box(X(i), -0.052, Z(i), 0.993, 0.104, 0.993, 'ffffff', 0.021, 0.011)
  const concrete = metal(scene, 'cast basalt', 1, 1, false)
  concrete.albedoTexture = surface(scene, 'concrete')
  concrete.bumpTexture = surface(scene, 'relief', true)
  concrete.bumpTexture.level = 0.92
  concrete.metallicTexture = surface(scene, 'packed', true)
  concrete.useRoughnessFromMetallicTextureAlpha = false
  concrete.useRoughnessFromMetallicTextureGreen = true
  concrete.useMetallnessFromMetallicTextureBlue = true
  concrete.useAmbientOcclusionFromMetallicTextureRed = true
  concrete.environmentIntensity = 0.32
  concrete.albedoColor.set(0.8, 0.842, 0.96)
  const slab = tile.build('wear surface', scene, concrete)
  slab.receiveShadows = true
  slab.freezeWorldMatrix()
  fragments(scene)
  const grid = CreateGround('picking plane', { width: 8, height: 8 }, scene)
  grid.visibility = 0
  return grid
}

// All fragments are part of a single unpickable static draw. Their footprints
// stay below the move markers. Give each broken edge a different profile.
function fragments(scene: Scene) {
  let seed = 5159
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const stones = new Assembly()
  const contact = new Assembly()
  const shades = ['93887d', '5e5b58', '998b79', '7a7975', 'c3b8ab', '716b65']
  function chip(x: number, z: number, r: number, h: number) {
    const n = 4 + Math.floor(rand() * 4),
      turn = rand() * TAU
    const pts: [number, number, number][] = []
    for (let j = 0; j < n; j++) {
      const angle = turn + (j * TAU) / n
      const radius = r * (0.65 + rand() * 0.47)
      pts.push([x + Math.cos(angle) * radius, 0.002, z + Math.sin(angle) * radius * 0.84])
    }
    const a = 0.45 + rand() * 0.37
    const center: [number, number, number] = [
      x + r * (rand() - 0.5) * 0.54,
      h,
      z + r * (rand() - 0.5) * 0.46,
    ]
    const top = pts.map(([u, , v]): [number, number, number] => [
      center[0] + (u - x) * a,
      h * (0.5 + rand() * 0.44),
      center[2] + (v - z) * a,
    ])
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      const tone = shades[Math.floor(rand() * shades.length)]
      stones.face([pts[j], pts[k], top[j]], '3b3632')
      stones.face([pts[k], top[k], top[j]], tone)
      stones.face([top[j], top[k], center], shades[Math.floor(rand() * shades.length)])
    }
    contact.decal(x + 0.19 * r, 0.0017, z + 0.24 * r, r * 3.86, r * 3.64)
  }
  // Broken aggregate around the old strikes, then larger spalls on the rim.
  for (const [cx, cy, r, count] of [
    [6.48, 3.53, 0.143, 41],
    [4.39, 5.54, 0.081, 16],
    [1.78, 3.84, 0.054, 14],
    [2.16, 1.31, 0.065, 12],
    [7.67, 6.3, 0.09, 14],
    [7.62, 7.69, 0.1, 8],
    [0.32, 5.8, 0.05, 12],
    [3.2, 2.3, 0.043, 6],
  ]) {
    for (let j = 0; j < count; j++) {
      const angle = TAU * rand(),
        d = r * (1 + rand() ** 2 * 1.94)
      const rock = 0.009 + r * rand() ** 3 * 0.4
      chip(
        cx - 4 + d * Math.cos(angle),
        4 - cy + d * Math.sin(angle),
        rock,
        rock * (0.56 + rand() * 0.54),
      )
    }
  }
  for (const [x, z, r] of [
    [3.31, -2.31, 0.128],
    [3.58, -2.19, 0.119],
    [3.21, -2.43, 0.07],
    [3.83, -3.66, 0.155],
    [3.51, -3.75, 0.119],
    [2.64, 0.65, 0.069],
    [2.29, 0.53, 0.071],
    [2.51, 0.27, 0.052],
  ]) {
    chip(x, z, r, r * 0.81)
    for (let j = 0; j < 20; j++)
      chip(
        x + (rand() - 0.5) * r * 3.95,
        z + (rand() - 0.5) * r * 3.85,
        0.004 + rand() ** 3 * 0.031,
        0.006 + rand() * 0.021,
      )
  }
  for (let j = 0; j < 158; j++) {
    const x = rand() * 7.86 - 3.93,
      z = Math.floor(rand() * 7) - 3 + rand() * 0.09 - 0.045
    chip(x, z, 0.008 + rand() ** 3 * 0.022, 0.006 + rand() * 0.016)
  }
  // A recessed inspection strip exposed through broken concrete in one seam.
  for (const [x, z] of [
    [3, 1.05],
    [-2, -2.9],
    [-3, 2.3],
  ]) {
    stones.box(x, 0.001, z, 0.068, 0.004, 0.29, '14191d', 0.009)
    for (let i = -2; i <= 2; i++)
      stones.box(x, 0.004, z + i * 0.052, 0.074, 0.009, 0.015, '9e7452', 0.003)
    for (let i = 0; i < 11; i++) chip(x + rand() * 0.13 - 0.065, z + rand() * 0.35 - 0.175, 0.016, 0.012)
  }
  const rubble = stones.build(
    'embedded aggregate',
    scene,
    metal(scene, 'broken concrete', 0.06, 0.86, false),
  )
  wear(rubble)
  const shade = flat(scene, 'crevice', '060606')
  shade.opacityTexture = scene.getTextureByName('falloff')
  shade.disableDepthWrite = true
  shade.alpha = 0.94
  contact.build('stone occlusion', scene, shade).freezeWorldMatrix()
  rubble.receiveShadows = true
  rubble.freezeWorldMatrix()
}
