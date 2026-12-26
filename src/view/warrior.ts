import { Bone } from '@babylonjs/core/Bones/bone'
import { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Animation } from '@babylonjs/core/Animations/animation'
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup'
import '@babylonjs/core/Animations/animatable'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Assembly, TAU } from './geometry.ts'
import type { Side } from '../game/rules.ts'

const black = '101622',
  joint = '283344',
  steel = '8995a4'
type Pivot = [number, number, number]
const pivots: Pivot[] = [
  [0, 0.43, 0],
  [0, 0.793, 0.031],
  [-0.222, 0.73, 0],
  [0.222, 0.73, 0],
  [0.343, 0.505, 0.17],
  [-0.111, 0.453, -0.042],
  [0.111, 0.453, 0.042],
]
const parents = [-1, 0, 0, 0, 3, -1, -1]
const names = ['spine', 'helmet', 'left arm', 'right arm', 'hammer', 'left leg', 'right leg']

export function forge(scene: Scene, side: Side, material: Material) {
  const a = new Assembly()
  const blue = side === 'Cyan'
  const enamel = blue ? '13afd9' : 'ff7515'
  const plate = blue ? '224f82' : 'a94711'
  const lamp = blue ? 1 : 2
  const stripe = (x: number, y: number, z: number, w: number, h: number, d: number, hot = false) => {
    a.lamp = hot ? lamp + 2 : lamp
    a.box(x, y, z, w, h, d, black)
    a.lamp = 0
  }

  // Pelvis, layered breastplate and rear power pack.
  a.joint = 0
  a.box(0, 0.462, 0, 0.31, 0.14, 0.217, black, 0.044, 0.02)
  a.box(0, 0.504, 0, 0.343, 0.077, 0.225, steel, 0.038, 0.008)
  a.box(0, 0.606, 0.005, 0.34, 0.194, 0.246, joint, 0.045, 0.012, 0.79)
  a.box(0, 0.705, 0, 0.432, 0.169, 0.29, plate, 0.064, 0.026, 0.74)
  a.box(0, 0.723, 0.121, 0.34, 0.122, 0.103, enamel, 0.026, 0.018, 0.62)
  a.box(0, 0.732, 0.172, 0.146, 0.066, 0.025, black, 0.009, 0.006)
  stripe(0, 0.735, 0.187, 0.093, 0.024, 0.008, true)
  a.box(0, 0.685, -0.145, 0.278, 0.208, 0.12, black, 0.026, 0.015)
  a.box(0, 0.685, -0.178, 0.205, 0.176, 0.09, plate, 0.02, 0.01, 0.86)
  for (let j = 0; j < 3; j++)
    stripe(0, 0.64 + j * 0.044, -0.226, 0.072 + j * 0.024, 0.019, 0.015, j === 2)
  for (const s of [-1, 1]) {
    a.box(s * 0.119, 0.708, -0.17, 0.045, 0.19, 0.097, steel, 0.014, 0.007)
    a.box(s * 0.15, 0.513, 0, 0.091, 0.122, 0.24, plate, 0.016, 0.012, 0.94)
    stripe(s * 0.119, 0.734, -0.222, 0.02, 0.072, 0.009)
    // Independent legs, recessed knee joint and reinforced sabaton.
    a.joint = s < 0 ? 5 : 6
    const x = s * 0.144,
      z = s * 0.068
    a.box(x, 0.382, z, 0.151, 0.187, 0.163, joint, 0.029, 0.012, 1.02)
    a.box(x, 0.266, z, 0.133, 0.093, 0.151, black, 0.023)
    a.box(x, 0.265, z + 0.067, 0.13, 0.112, 0.084, enamel, 0.018, 0.012, 0.76)
    a.box(x, 0.187, z, 0.167, 0.148, 0.171, plate, 0.022, 0.015, 0.86)
    a.box(x, 0.128, z + 0.036, 0.188, 0.11, 0.262, black, 0.037, 0.015)
    a.box(x, 0.151, z + 0.096, 0.162, 0.063, 0.154, steel, 0.026, 0.009)
    a.box(x, 0.186, z - 0.077, 0.116, 0.086, 0.042, joint, 0.01)
    stripe(x, 0.181, z - 0.099, 0.084, 0.019, 0.01)
    // Heavy overlapping shoulder shells with luminous rank strips.
    a.joint = s < 0 ? 2 : 3
    const sx = s * 0.245
    a.box(sx, 0.649, 0, 0.136, 0.2, 0.173, black, 0.039, 0.014)
    a.box(sx, 0.713, 0, 0.187, 0.146, 0.272, steel, 0.042, 0.016, 1.08)
    a.box(sx, 0.762, 0, 0.203, 0.132, 0.293, enamel, 0.052, 0.022, 1.07)
    a.box(sx, 0.816, 0, 0.15, 0.049, 0.235, plate, 0.035, 0.009)
    a.box(sx, 0.842, 0, 0.098, 0.006, 0.181, black, 0.015)
    stripe(sx, 0.849, 0.004, 0.042, 0.012, 0.146)
    stripe(sx, 0.749, -0.147, 0.121, 0.026, 0.012)
    a.box(s * 0.278, 0.579, 0.034, 0.143, 0.118, 0.165, joint, 0.027, 0.011)
    const f = s > 0 ? 0.118 : 0.057
    a.box(s * 0.306, 0.533, f, 0.162, 0.132, 0.194, plate, 0.028, 0.014, 0.86)
    a.box(s * 0.311, 0.534, f, 0.17, 0.045, 0.202, steel, 0.034, 0.005)
    a.box(s * 0.343, 0.505, s > 0 ? 0.17 : 0.096, 0.132, 0.117, 0.134, black, 0.024, 0.012)
    a.joint = 0
  }
  // Faceted close helm, wrap-around visor and respirator.
  a.joint = 1
  a.drum(0, 0.816, 0.022, 0.113, 0.073, black, 10)
  a.box(0, 0.899, 0.029, 0.247, 0.181, 0.24, joint, 0.063, 0.023, 0.84)
  a.box(0, 0.913, 0.066, 0.254, 0.079, 0.229, black, 0.065, 0.012)
  a.lamp = lamp
  a.box(0, 0.916, 0.07, 0.257, 0.03, 0.233, black, 0.061)
  a.lamp = 0
  stripe(0, 0.919, 0.189, 0.128, 0.013, 0.009, true)
  a.box(0, 0.968, 0.021, 0.257, 0.094, 0.268, plate, 0.057, 0.021, 1.06)
  a.box(0, 1.001, 0.016, 0.168, 0.046, 0.23, enamel, 0.038, 0.012)
  a.box(0, 1.024, 0.018, blue ? 0.046 : 0.084, 0.014, 0.21, steel, 0.005, 0.003)
  a.box(0, 0.865, 0.145, 0.103, 0.084, 0.071, steel, 0.016, 0.009, 0.71)
  a.box(0, 0.856, 0.183, 0.054, 0.044, 0.012, black, 0.004)
  for (const s of [-1, 1]) {
    a.box(s * 0.114, 0.899, 0.005, 0.056, 0.126, 0.145, enamel, 0.018, 0.009)
    stripe(s * 0.121, 0.921, -0.07, 0.032, 0.036, 0.01)
  }
  stripe(0, 0.944, -0.115, 0.116, 0.022, 0.014)
  // Long haft, weighted pommel, central power cell and twin impact faces.
  a.joint = 4
  const hx = 0.343,
    hz = 0.17
  a.drum(hx, 0.731, hz, 0.031, 0.92, steel, 8)
  a.drum(hx, 0.49, hz, 0.034, 0.295, black, 8)
  a.drum(hx, 0.288, hz, 0.047, 0.072, steel, 8, 0.7)
  a.drum(hx, 1.01, hz, 0.047, 0.134, joint, 8, 0.74)
  for (const y of [0.344, 0.629, 0.963, 1.045]) {
    a.lamp = lamp
    a.drum(hx, y, hz, 0.036, 0.024, black, 8)
    a.lamp = 0
  }
  const hy = 1.157
  const yaw = -1.28
  a.orient(
    yaw,
    hx - hx * Math.cos(yaw) - hz * Math.sin(yaw),
    hz - hz * Math.cos(yaw) + hx * Math.sin(yaw),
  )
  a.box(hx, hy, hz, 0.175, 0.174, 0.39, joint, 0.022, 0.015)
  a.box(hx, hy, hz, 0.203, 0.198, 0.125, enamel, 0.017, 0.013)
  a.box(hx, hy + 0.104, hz, 0.156, 0.016, 0.08, black, 0.004)
  stripe(hx, hy + 0.116, hz, 0.113, 0.012, 0.046, true)
  for (const s of [-1, 1]) {
    a.box(hx, hy, hz + s * 0.161, 0.22, 0.22, 0.09, steel, 0.014, 0.017)
    a.box(hx, hy, hz + s * 0.22, 0.212, 0.206, 0.047, black, 0.009, 0.009)
    a.lamp = lamp
    a.box(hx, hy, hz + s * 0.113, 0.205, 0.203, 0.036, black, 0.006)
    a.lamp = 0
    stripe(hx, hy, hz + s * 0.245, 0.137, 0.048, 0.009)
  }
  return a.build(side + ' rig', scene, material)
}

export function baseplate(scene: Scene, side: Side, material: Material, royal = false) {
  const a = new Assembly()
  const lamp = side === 'Cyan' ? 1 : 2
  if (royal) {
    a.drum(0, 1.04, 0.024, 0.152, 0.062, 'ffbf46', 10, 0.86)
    for (let i = 0; i < 8; i++) {
      a.orient((i * TAU) / 8)
      a.box(0, 1.104, 0.142, 0.04, 0.126, 0.042, 'ffd56a', 0.009, 0.006, 1.9, 0.027)
      a.lamp = 4
      a.box(0, 1.171, 0.17, 0.037, 0.028, 0.037, black)
      a.lamp = 0
    }
  } else {
    a.drum(0, 0.032, 0, 0.377, 0.059, black, 40, 1.02)
    a.drum(0, 0.06, 0, 0.336, 0.032, joint, 40, 1.05)
    a.lamp = lamp
    a.drum(0, 0.036, 0, 0.383, 0.023, black, 40)
    a.arc(0, 0.064, 0, 0.374, 0.039, black)
    const segments = side === 'Cyan' ? 4 : 3
    for (let i = 0; i < segments; i++) {
      a.arc(0, 0.078, 0, 0.312, 0.014, black, (i * TAU) / segments + 0.12, TAU / segments - 0.24, 12)
    }
    a.lamp = 0
  }
  return a.build(royal ? 'crown' : 'base', scene, material)
}

export class Warrior {
  readonly body: Mesh
  readonly plinth: Mesh
  readonly crown: Mesh
  private bones: Bone[] = []
  private strike: AnimationGroup
  private euler = Vector3.Zero()
  private point = Vector3.Zero()
  private swing = false

  constructor(scene: Scene, id: number, model: Mesh, base: Mesh, upgrade: Mesh) {
    const body = (this.body = model.clone('guard ' + id, null, true))
    body.setEnabled(true)
    body.isPickable = true
    body.metadata = { id }
    this.plinth = base.clone('pedestal ' + id, null, true)
    this.crown = upgrade.clone('crown ' + id, null, true)
    const rig = (body.skeleton = new Skeleton('guard', String(id), scene))
    pivots.forEach(([x, y, z], i) => {
      const p = parents[i]
      const [px, py, pz] = pivots[p] ?? [0, 0, 0]
      this.bones.push(
        new Bone(names[i], rig, this.bones[p] ?? null, Matrix.Translation(x - px, y - py, z - pz)),
      )
    })
    // Scrub authored shoulder and wrist angles at the same normalized time as impact.
    const group = (this.strike = new AnimationGroup('hammer blow ' + id, scene))
    const keyframes = [
      [0, 0, -0.05],
      [29, -0.3, 0],
      [46, -1.73, 0.89],
      [51, -1.8, 1.02],
      [60, -0.9, 2.02],
      [65, -0.82, 2.07],
      [79, -0.55, 0.35],
      [100, 0, -0.05],
    ]
    for (const i of [3, 4]) {
      const track = new Animation(
        names[i],
        'rotation',
        100,
        Animation.ANIMATIONTYPE_VECTOR3,
        Animation.ANIMATIONLOOPMODE_CONSTANT,
      )
      track.setKeys(
        keyframes.map((k) => ({ frame: k[0], value: new Vector3(k[i - 2], 0, i === 4 ? -0.13 : 0) })),
      )
      group.addTargetedAnimation(track, this.bones[i])
    }
  }

  setKing(king: boolean, progress = 1) {
    const growth = king ? progress : 0
    this.crown.setEnabled(king)
    this.body.scaling.set(1, 1 + 0.08 * growth, 1)
    this.bones[4].setScale(this.point.setAll(1 + 0.16 * growth))
  }

  scaleBody(width: number, height = width) {
    this.body.scaling.set(width, height * (this.crown.isEnabled() ? 1.08 : 1), width)
  }

  private rotate(i: number, x = 0, y = 0, z = 0) {
    this.bones[i].setRotation(this.euler.set(x, y, z))
  }

  breathe(shift: number) {
    this.bones[0].setPosition(this.point.set(0, 0.43 + shift, 0))
  }

  pose(stride: number, attack = -1) {
    this.breathe(0)
    this.rotate(
      0,
      attack >= 0 ? Math.sin(attack * Math.PI) * 0.14 : 0,
      attack >= 0 ? -0.34 * Math.sin(attack * Math.PI) : stride * 0.1,
    )
    this.rotate(1, 0, 0.1)
    this.rotate(2, -stride * 0.38)
    this.rotate(5, stride * 0.52)
    this.rotate(6, -stride * 0.52)
    if (attack >= 0) {
      if (!this.swing) {
        this.strike.start(false).pause()
        this.swing = true
      }
      this.strike.goToFrame(attack * 100)
    } else {
      if (this.swing) {
        this.strike.stop()
        this.swing = false
      }
      this.rotate(3, stride * 0.23)
      this.rotate(4, -0.055, 0, -0.286)
    }
  }
}
