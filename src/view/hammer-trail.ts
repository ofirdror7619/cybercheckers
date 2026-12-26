import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Constants } from '@babylonjs/core/Engines/constants'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import { flat } from './geometry.ts'
import type { Warrior } from './warrior.ts'

const samples = 28
// A reusable swept strip attached to the real hammer, fading after 7% of
// playback. Each cross section has a white edge and a softer blue underside.
export class HammerTrail {
  private mesh: Mesh
  private positions = new Float32Array(samples * 4 * 3)
  private colors = new Float32Array(samples * 4 * 4)
  private frames = Array.from({ length: samples }, () => ({
    t: -1,
    p: Vector3.Zero(),
    axis: Vector3.Zero(),
  }))
  private point = Vector3.Zero()
  private tip = Vector3.Zero()
  private axis = Vector3.Zero()
  private widths = [-0.142, -0.033, -0.021, 0.034]

  constructor(scene: Scene) {
    const mesh = (this.mesh = new Mesh('hammer wake', scene))
    const data = new VertexData()
    data.positions = this.positions
    data.colors = this.colors
    data.indices = []
    for (let i = 0; i < samples * 4 - 4; i++)
      if (i % 4 !== 3) data.indices.push(i, i + 1, i + 4, i + 1, i + 5, i + 4)
    data.applyToMesh(mesh, true)
    const m = flat(scene, 'ion wake', 'ffffff')
    m.alphaMode = Constants.ALPHA_ADD
    m.backFaceCulling = false
    m.disableDepthWrite = true
    mesh.material = m
    mesh.hasVertexAlpha = true
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    this.clear()
  }
  clear() {
    for (const f of this.frames) f.t = -1
    this.mesh.setEnabled(false)
  }
  update(actor: Warrior, t: number, enabled: boolean) {
    const body = actor.body
    const skeleton = body.skeleton!
    skeleton.computeAbsoluteMatrices(true)
    body.computeWorldMatrix(true)
    const bone = skeleton.bones[4]
    bone.getAbsolutePositionFromLocalToRef(this.point.set(0, 0.652, 0), body, this.tip)
    if (!enabled || t < 0.49 || t > 0.672) {
      this.mesh.setEnabled(false)
      return this.tip
    }
    if (t < 0.604 && t - this.frames[0].t > 0.002) {
      const frame = this.frames.pop()!
      frame.p.copyFrom(this.tip)
      bone.getAbsolutePositionFromLocalToRef(this.point.set(0, 0.48, 0), body, this.axis)
      this.tip.subtractToRef(this.axis, frame.axis)
      frame.axis.normalize()
      frame.t = t
      this.frames.unshift(frame)
    }
    this.mesh.setEnabled(this.frames[1].t >= 0)
    const amber = actor.side === 'Amber'
    for (let k = 0; k < samples; k++) {
      const f = this.frames[k]
      const alpha = Math.max(0, 1 - (t - f.t) / 0.068)
      for (let i = 0; i < 4; i++) {
        const vi = k * 4 + i
        if (f.t < 0) {
          this.positions.copyWithin(vi * 3, (vi - 4) * 3, (vi - 3) * 3)
          this.colors[vi * 4 + 3] = 0
          continue
        }
        f.axis.scaleToRef(this.widths[i] * alpha, this.point)
        this.point.addInPlace(f.p).toArray(this.positions, vi * 3)
        this.colors[vi * 4] = amber ? 1 : i === 2 ? 0.52 : 0.015
        this.colors[vi * 4 + 1] = amber ? (i === 2 ? 0.8 : 0.26) : i === 2 ? 1 : 0.64
        this.colors[vi * 4 + 2] = amber ? (i === 2 ? 0.35 : 0.01) : 1
        this.colors[vi * 4 + 3] = (i === 0 || i === 3 ? 0 : 0.92) * alpha * alpha
      }
    }
    this.mesh.updateVerticesData('position', this.positions)
    this.mesh.updateVerticesData('color', this.colors)
    return this.tip
  }
}
