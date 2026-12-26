import { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Assembly, TAU } from './geometry.ts'
import { IdleMotion } from './idle.ts'
import { WarriorPose } from './warrior-pose.ts'
import type { Side } from '../game/rules.ts'

const black = '101622'
export function baseplate(scene: Scene, side: Side, material: Material, royal = false) {
  const a = new Assembly()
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
    // Encode faction once in the shared vertex colors. Leave room around
    // the housing for the selected warrior's fixed sight.
    const tint = side === 'Cyan' ? '00dafa' : 'ff7715'
    a.drum(0, 0.04, 0, 0.397, 0.072, tint, 48, 0.96)
    a.arc(0, 0.076, 0, 0.485, 0.088, tint)
  }
  const mesh = a.build(royal ? 'crown' : 'base', scene, material)
  if (royal) {
    // Fit the original crown to the narrower helm, keeping its seat at y=1.01.
    mesh.bakeTransformIntoVertices(
      Matrix.Scaling(0.68, 0.75, 0.68).multiply(Matrix.Translation(0, 0.2525, 0)),
    )
    const values = new Float32Array(mesh.getTotalVertices() * 4)
    for (let i = 0; i < values.length; i += 4) values[i] = 1
    mesh.setVerticesData('matricesIndices', values, false, 4)
    mesh.setVerticesData('matricesWeights', values, false, 4)
  }
  return mesh
}

export class Warrior {
  readonly side: Side
  readonly body: Mesh
  readonly plinth: Mesh
  readonly crown: Mesh
  unarmed = false
  readonly idle = new IdleMotion()
  private joints: WarriorPose
  private point = Vector3.Zero()
  constructor(
    scene: Scene,
    id: number,
    model: Mesh,
    finish: Material,
    base: Mesh,
    upgrade: Mesh,
    side: Side,
  ) {
    this.side = side
    const body = (this.body = model.clone('guard ' + id, null, true))
    body.material = finish
    body.isPickable = true
    body.metadata = { id }
    this.plinth = base.clone('pedestal ' + id, null, true)
    this.crown = upgrade.clone('crown ' + id, null, true)
    const rig = (body.skeleton = new Skeleton('guard', String(id), scene))
    body.numBoneInfluencers = 1
    rig.useTextureToStoreBoneMatrices = false
    this.joints = new WarriorPose(rig, [])
    this.crown.skeleton = rig
    this.crown.numBoneInfluencers = 1
  }
  setKing(king: boolean, progress = 1) {
    const growth = king ? progress : 0
    this.crown.setEnabled(king)
    this.body.scaling.set(1, 1 + 0.15 * growth, 1)
    this.body.skeleton!.bones[4].setScale(this.point.setAll(1 + 0.25 * growth))
  }
  scaleBody(width: number, height = width) {
    this.body.scaling.set(width, height * (this.crown.isEnabled() ? 1.15 : 1), width)
  }
  pose(stride: number, attack = -1, ground = false, idle?: IdleMotion, targetScale = 1, defend = 0) {
    if (this.unarmed) return this.joints.box(stride, attack, idle, targetScale, defend)
    this.joints.pose(stride, attack, ground, idle)
  }
}
