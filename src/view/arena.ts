import type { Scene } from '@babylonjs/core/scene'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import '@babylonjs/core/Meshes/instancedMesh'
import { Constants } from '@babylonjs/core/Engines/constants'
import { dark } from '../game/rules.ts'
import { Assembly, flat, metal, TAU, texture, X, Z } from './geometry.ts'

function tileSurface(scene: Scene) {
  return texture(scene, 'machined surface', 512, (g) => {
    g.fillStyle = '#eeeeee'
    g.fillRect(0, 0, 512, 512)
    let seed = 7
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 17000; i++) {
      g.fillStyle = random() > 0.5 ? '#00000008' : '#ffffff35'
      g.fillRect(random() * 512, random() * 512, random() * 75 + 2, random() * 2)
    }
    g.lineWidth = 3
    g.strokeStyle = '#131b2330'
    g.strokeRect(15, 15, 482, 482)
    g.lineWidth = 2
    g.strokeStyle = '#ffffffcc'
    g.strokeRect(18, 18, 476, 476)
    g.translate(256, 256)
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2)
      g.fillStyle = '#12192950'
      g.beginPath()
      g.moveTo(222, 222)
      g.lineTo(222, 202)
      g.lineTo(202, 222)
      g.fill()
      g.fillStyle = '#10152030'
      for (let j = 0; j < 3; j++) g.fillRect(148 + j * 10, 229, 5, 6)
    }
    const film = g.createRadialGradient(0, 0, 122, 0, 0, 327)
    film.addColorStop(0, '#0b172000')
    film.addColorStop(1, '#030b145c')
    g.fillStyle = film
    g.fillRect(-256, -256, 512, 512)
  })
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
  tile.box(0, -0.052, 0, 0.991, 0.104, 0.991, 'ffffff', 0.025, 0.016)
  const surface = tileSurface(scene)
  for (const shade of [false, true]) {
    const m = metal(scene, 'tile', shade ? 0.23 : 0.18, shade ? 0.51 : 0.44, false)
    m.albedoTexture = surface
    if (shade) m.albedoColor.copyFromFloats(0.012, 0.022, 0.039)
    else m.albedoColor.copyFromFloats(0.245, 0.34, 0.431)
    const base = tile.build(shade ? 'graphite' : 'steel', scene, m)
    base.receiveShadows = true
    let count = 0
    for (let i = 0; i < 64; i++)
      if (dark(i) === shade) {
        const sq = count++ ? base.createInstance('tile') : base
        sq.position.set(X(i), 0, Z(i))
        sq.freezeWorldMatrix()
      }
  }
  const grid = CreateGround('picking plane', { width: 8, height: 8 }, scene)
  grid.visibility = 0
  return grid
}
