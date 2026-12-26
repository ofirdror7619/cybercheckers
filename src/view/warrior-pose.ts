import { Bone } from '@babylonjs/core/Bones/bone'
import type { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { IdleMotion } from './idle.ts'
import { bind } from './warrior-skin.ts'

// Time, grip XYZ (mm), shaft pitch/roll, die twist, hand separation,
// hip yaw, shoulder yaw, forward lean, compression, lateral and forward weight shift.
const guard = [124, 557, 246, 0.23, 1.31, -0.36, 243, 0, 0, 0, 0, 0, 0]
const strike = [
  [0, ...guard],
  [0.19, ...guard],
  [0.32, 116, 527, 263, 0.18, 1.43, -0.22, 243, -0.49, -0.42, 0.15, 74, -34, -50],
  [0.405, 87, 684, 280, 0.16, 1.07, -0.3, 212, -0.74, -1.06, -0.04, 56, -41, -54],
  [0.46, 54, 812, 267, 0.16, 0.81, -0.34, 180, -0.69, -1.32, -0.12, 38, -42, -51],
  [0.505, 45, 869, 277, 0.26, 0.72, -0.44, 162, -0.51, -1.22, -0.09, 32, -35, -40],
  [0.541, 35, 848, 295, 0.8, 0.61, -0.85, 138, -0.15, -0.915, 0.02, 38, -22, -18],
  [0.576, 35, 805, 296, 1.18, 0.328, -1.26, 119, 0.1, -0.456, 0.08, 54, -8, 3],
  [0.6, 29, 752, 290, 1.34, 0.196, -1.54, 108, 0.29, -0.192, 0.095, 69, 9, 13],
  [0.649, 29, 752, 290, 1.34, 0.196, -1.54, 108, 0.29, -0.192, 0.095, 69, 9, 13],
  [0.696, -14, 728, 289, 1.51, -0.14, -1.64, 112, 0.6, 0.46, 0.2, 78, 32, 35],
  [0.735, -29, 676, 259, 1.53, -0.15, -1.68, 125, 0.67, 0.82, 0.24, 81, 46, 31],
  [0.786, 50, 595, 258, 1.19, 0.28, -1.18, 154, 0.39, 0.64, 0.19, 47, 35, 14],
  [0.87, ...guard],
  [1, ...guard],
]

// Monotone tangents keep the swing accelerating into the contact hold and avoid
// overshooting it. Compute once outside the render loop.
const tangents = strike.map((p, i) =>
  p.map((y, k) => {
    if (!i || i === strike.length - 1 || k === 0) return 0
    const a = strike[i - 1],
      b = strike[i + 1]
    const entering = (y - a[k]) / (p[0] - a[0]),
      leaving = (b[k] - y) / (b[0] - p[0])
    return entering * leaving > 0 ? (2 * entering * leaving) / (entering + leaving) : 0
  }),
)
const names = [
  'spine',
  'helmet',
  'left upper arm',
  'right upper arm',
  'hammer',
  'left leg',
  'right leg',
  'left forearm',
  'right forearm',
  'left glove',
  'right glove',
  'pelvis',
  'left shin',
  'right shin',
  'left boot',
  'right boot',
]
// The last jump drives the striking shoe into the floor. Intermediate
// jumps keep the high follow-through, ready for the next opponent.
// Pitch compensates for the longer haft. Both scales meet y=0 on the
// same bevel vertex, checked against the entire head in the pose tests.
export const floorTime = 0.736
const downstroke = [0, -39, 623, 264, 1.564014, -0.04, -2.62, 115, 0.55, 0.19, 0.33, 120, 40, 31]
const hip = bind[0][1]
const height = 0.568
const size = 1.085

function ramp(t: number, start: number, end: number) {
  if (t <= start) return 0
  if (t >= end) return 1
  const x = (t - start) / (end - start)
  return x * x * (3 - 2 * x)
}

export class WarriorPose {
  private axes = Vector3.Zero()
  private origin = Vector3.Zero()
  private elbow = Vector3.Zero()
  private palm = Vector3.Zero()
  private shoulder = Vector3.Zero()
  private bend = Vector3.Zero()
  private x = Vector3.Zero()
  private y = Vector3.Zero()
  private z = Vector3.Zero()
  private wrist = Quaternion.Identity()
  private q = Quaternion.Identity()
  private rotation = Quaternion.Identity()
  private grip = Array<number>(strike[0].length).fill(0)
  private waist = Vector3.Zero()
  private knee = Vector3.Zero()
  private foot = Vector3.Zero()
  private bones: Bone[]
  constructor(rig: Skeleton, bones: Bone[]) {
    this.bones = bones
    bind.forEach(([x, y, z], i) => {
      const parent = i !== 0 && i !== 5 && i !== 6 && i < 11
      bones.push(
        new Bone(
          names[i],
          rig,
          parent ? bones[0] : null,
          Matrix.Translation(x / 1000, (y - (parent ? hip : 0)) / 1000, z / 1000),
        ),
      )
    })
    bones[0].setScale(this.axes.setAll(size))
    bones[11].setScale(this.axes.setAll(size))
  }

  // Orient the segment along local -Y, keeping its armored outside facing out.
  private segment(i: number, start: Vector3, end: Vector3, length: number) {
    const b = this.bones[i]
    b.position = start
    start.subtractToRef(end, this.y)
    const scale = this.y.length() / length
    this.y.normalize()
    this.x.set(1, 0, 0)
    Vector3.CrossToRef(this.x, this.y, this.z)
    this.z.normalize()
    Vector3.CrossToRef(this.y, this.z, this.x)
    Quaternion.RotationQuaternionFromAxisToRef(this.x, this.y, this.z, this.q)
    b.setRotationQuaternion(this.q)
    b.setScale(this.axes.set(1, scale, 1))
  }

  private arm(s: number, spacing: number, idle?: IdleMotion) {
    const i = s < 0 ? 2 : 3
    const palm = this.palm
    palm.set(0, spacing, 0).rotateByQuaternionToRef(this.rotation, palm).addInPlace(this.origin)
    const hand = this.bones[i + 7]
    // Orient each glove around the axis independently of the striking faces.
    this.y.set(0, 1, 0).rotateByQuaternionToRef(this.rotation, this.y)
    this.x.set(1, -0.18 * s, -0.98 * s)
    Vector3.CrossToRef(this.x, this.y, this.z)
    this.z.normalize()
    Vector3.CrossToRef(this.y, this.z, this.x)
    Quaternion.RotationQuaternionFromAxisToRef(this.x, this.y, this.z, this.q)
    // The upper glove always carries the hammer. The lower glove clears
    // the shaft along an outward arc before lifting to the temple.
    const reach = s > 0 && idle ? idle.reach : 0
    const release = s > 0 && idle ? idle.release : 0
    if (idle && (reach || release)) {
      const free = reach + release
      const arc = 4 * free * (1 - free)
      palm.x += (0.139 - palm.x) * reach + (0.236 - palm.x) * release + (reach ? 0.105 : 0.035) * arc
      palm.y +=
        (0.438 + 0.014 * idle.scratch - palm.y) * reach +
        (-0.045 + 0.018 * idle.flick - palm.y) * release
      palm.z +=
        (0.039 + 0.012 * idle.scratch - palm.z) * reach +
        (0.16 - palm.z) * release +
        (reach ? 0.102 : 0.025) * arc
      Quaternion.RotationYawPitchRollToRef(
        -0.3,
        0.12,
        reach ? -0.86 + 0.12 * idle.scratch : 0.62 + 0.21 * idle.flick,
        this.wrist,
      )
      Quaternion.SlerpToRef(this.q, this.wrist, free, this.q)
      this.x.set(1, 0, 0).rotateByQuaternionToRef(this.q, this.x)
    }
    hand.position = palm
    hand.setRotationQuaternion(this.q)
    palm.addInPlace(this.x.scaleInPlace(s * 0.094))
    const shoulder = this.shoulder.set(
      s * 0.175,
      0.266 + (idle?.shoulder ?? 0) * 0.001,
      (idle?.retract ?? 0) * 0.001,
    )
    // Two-link solution. The elbow pole stays outside the breastplate.
    palm.subtractToRef(shoulder, this.y)
    const d = this.y.length()
    this.y.normalize()
    const along = (d * d + 0.186 ** 2 - 0.218 ** 2) / (2 * d)
    // Ease the last few degrees of extension instead of snapping to a straight elbow.
    const slack = 0.186 ** 2 - along ** 2
    const lift = Math.sqrt((slack + Math.hypot(slack, 0.002)) / 2)
    this.bend.set(s * 0.92, -1, -0.18 + reach * 1.35)
    this.y.scaleToRef(Vector3.Dot(this.bend, this.y), this.x)
    this.bend.subtractInPlace(this.x).normalize().scaleInPlace(lift)
    this.y.scaleToRef(along, this.elbow)
    this.elbow.addInPlace(shoulder).addInPlace(this.bend)
    this.segment(i, shoulder, this.elbow, 0.186)
    this.segment(i + 5, this.elbow, palm, 0.2)
  }

  private leg(s: number, stride: number, planted: boolean) {
    const g = this.grip
    const hip = this.waist.set(s * 0.086, 0, s * 0.036)
    Quaternion.RotationYawPitchRollToRef(g[8], 0, 0, this.q)
    hip.rotateByQuaternionToRef(this.q, hip)
    hip.addInPlaceFromFloats(g[12] * 0.001, height - g[11] * 0.001, g[13] * 0.001)
    const k = s < 0 ? 0 : 1
    const knee = this.knee.set(
      s * (0.139 + g[11] * 0.00027) + g[12] * 0.00051,
      0.329 - g[11] * 0.00053,
      0.012 + s * 0.036 + g[11] * 0.00103 + s * stride * 0.101,
    )
    const foot = this.foot.set(
      s * 0.17,
      0.147 + Math.max(0, stride * s) * 0.047,
      s * (0.036 + stride * 0.197),
    )
    this.link(5 + k, 12 + k, hip, knee)
    this.link(12 + k, 14 + k, knee, foot)
    this.bones[14 + k].position = foot
    this.bones[14 + k].setRotation(this.axes.set(-stride * s * 0.17, planted ? 0 : g[8] * 0.11, 0))
  }

  private link(i: number, j: number, start: Vector3, end: Vector3) {
    const a = bind[i],
      b = bind[j]
    this.x.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    end.subtractToRef(start, this.y)
    const stretch = (this.y.length() * 1000) / this.x.length()
    Quaternion.FromUnitVectorsToRef(this.x.normalize(), this.y.normalize(), this.q)
    const bone = this.bones[i]
    bone.position = start
    bone.setRotationQuaternion(this.q)
    bone.setScale(this.axes.set(1, stretch, 1))
  }

  pose(stride: number, t: number, ground: boolean, idle?: IdleMotion) {
    let j = 1
    while (j < strike.length - 1 && t > strike[j][0]) j++
    const a = strike[j - 1],
      b = strike[j]
    const u = Math.max(0, (t - a[0]) / (b[0] - a[0]))
    const k = u * u * (3 - 2 * u)
    const g = this.grip
    for (let i = 1; i < g.length; i++)
      g[i] =
        a[i] +
        (b[i] - a[i]) * k +
        (b[0] - a[0]) * u * (1 - u) * ((1 - u) * tangents[j - 1][i] - u * tangents[j][i])
    if (ground && t > 0.649 && t < 0.854) {
      const fade = Math.min(1, (t - 0.649) / (floorTime - 0.649), (0.854 - t) / 0.105)
      const weight = fade * fade * (3 - 2 * fade)
      for (let i = 1; i < g.length; i++) {
        const target = i === 4 && this.bones[4].getScale().x > 1 ? 1.433582 : downstroke[i]
        g[i] += (target - g[i]) * weight
      }
    }
    // Keep the die above the shoulder within the tile. Use the existing
    // approach and recovery to unfold into the unchanged combat stroke.
    let headRoom = 0,
      crownTilt = 0
    if (idle) {
      const u = t < 0.19 ? Math.min(1, 1 - t / 0.19) : Math.max(0, (t - 0.87) / 0.13)
      const rest = u * u * (3 - 2 * u)
      this.bones[4].getScaleToRef(this.axes)
      const growth = (this.axes.x - 1) * 4
      headRoom = rest * growth
      // The full crown is already present as the hammer grows. Carry
      // the die around it, then bring the haft back toward the center.
      const arc = growth * (1 - growth)
      crownTilt = -0.71 * arc
      g[1] += rest * (88 - 51 * growth - 84 * arc - guard[0])
      g[2] += rest * (552 + 26 * growth + 64 * arc - guard[1]) + idle.lift
      g[3] += rest * (245 + 24 * growth - guard[2])
      g[4] += rest * (-0.218 - 0.03 * growth - guard[3])
      g[5] += rest * (0.697 - 0.29 * growth - guard[4])
      g[6] += rest * (-0.42 - guard[5]) + idle.die
      g[7] += idle.slide
      g[8] += idle.hips
      g[9] += idle.twist
      g[10] -= 0.012 * idle.breath
      g[11] += idle.lower
      g[12] += idle.shift
    }
    const step = Math.max(0, stride)
    this.origin.set(g[1] / 1000, (g[2] - hip) / 1000 + step * 0.052, g[3] / 1000 + step * 0.032)
    Quaternion.RotationAxisToRef(Vector3.RightReadOnly, g[4] + stride * 0.05, this.rotation)
    Quaternion.RotationAxisToRef(this.axes.set(0, 0, 1), g[5] + stride * 0.045, this.q)
    this.rotation.multiplyInPlace(this.q)
    Quaternion.RotationAxisToRef(Vector3.UpReadOnly, g[6], this.q)
    this.rotation.multiplyInPlace(this.q)
    // Keep translation separate from rotation and uniform king scaling. Editing
    // the matrix here would decompose it every frame and drift from unit scale.
    this.bones[4].position = this.origin
    this.bones[4].setRotationQuaternion(this.rotation)
    this.arm(-1, g[7] / 1000, idle)
    this.arm(1, 0, idle)
    this.body(stride, t, idle, headRoom, crownTilt)
  }

  // In guard the glove sits on the forearm axis. Solve to the knuckles,
  // then back up along the forearm to find the cuff of the gauntlet.
  private fist(s: number, x: number, y: number, z: number, idle?: IdleMotion) {
    const i = s < 0 ? 2 : 3
    const palm = this.palm.set(x, y, z)
    const shoulder = this.shoulder.set(
      s * 0.175,
      0.266 + (idle?.shoulder ?? 0) * 0.001,
      (idle?.retract ?? 0) * 0.001,
    )
    palm.subtractToRef(shoulder, this.y)
    const d = this.y.length()
    this.y.normalize()
    const along = (d * d + 0.186 ** 2 - 0.312 ** 2) / (2 * d)
    const lift = Math.sqrt(Math.max(0, 0.186 ** 2 - along ** 2))
    this.bend.set(s * 0.57, -1, -0.27)
    this.y.scaleToRef(Vector3.Dot(this.bend, this.y), this.x)
    this.bend.subtractInPlace(this.x).normalize().scaleInPlace(lift)
    this.y.scaleToRef(along, this.elbow)
    this.elbow.addInPlace(shoulder).addInPlace(this.bend)

    this.elbow.subtractToRef(palm, this.x)
    this.x.normalize().scaleInPlace(s)
    Vector3.CrossToRef(this.x, Vector3.UpReadOnly, this.z)
    this.z.normalize()
    Vector3.CrossToRef(this.z, this.x, this.y)
    Quaternion.RotationQuaternionFromAxisToRef(this.x, this.y, this.z, this.q)
    const hand = this.bones[i + 7]
    hand.position = palm
    hand.setRotationQuaternion(this.q)
    palm.addInPlace(this.x.scaleInPlace(s * 0.094))
    this.segment(i, shoulder, this.elbow, 0.186)
    this.segment(i + 5, this.elbow, palm, 0.2)
  }

  box(stride: number, t: number, idle: IdleMotion | undefined, targetScale: number, defend: number) {
    // Load the back leg, drive through the hips, then turn the shoulder
    // and extend the rear hand. Return the glove before resetting the feet.
    const load = ramp(t, 0.19, 0.468)
    const plant = ramp(t, 0.442, 0.58)
    const turn = ramp(t, 0.493, 0.6)
    // The fist still has forward speed at contact. Carry the shoulder
    // through the hit while the elbow folds back along a lower arc.
    const snap = Math.max(0, Math.min(1, (t - 0.527) / (0.6 - 0.527)))
    const pull = ramp(t, 0.628, 0.76)
    const extend = snap * snap * (2 - snap) * (1 - pull)
    const follow = ramp(t, 0.6, 0.638) * (1 - ramp(t, 0.638, 0.745))
    const recover = ramp(t, 0.649, 0.84)
    const tuck = pull - recover
    const coil = load - turn
    const drive = turn - recover
    const g = this.grip
    g[8] = 0.08 + 0.29 * load - 0.78 * plant + 0.49 * recover + (idle?.hips ?? 0)
    g[9] = 0.16 + 0.45 * coil - 0.88 * drive - 0.075 * follow + (idle?.twist ?? 0) - 0.13 * defend
    g[10] = 0.055 - 0.085 * coil + 0.065 * drive + 0.04 * follow - 0.012 * (idle?.breath ?? 0)
    g[11] = 21 + 47 * load - 8 * plant - 39 * recover + 8 * follow + (idle?.lower ?? 0)
    g[12] = 35 * load - 65 * plant + 30 * recover + (idle?.shift ?? 0)
    g[13] = -52 * load + 127 * plant - 75 * recover + 19 * follow

    const lift = (idle?.lift ?? 0) * 0.001
    const slide = (idle?.slide ?? 0) * 0.001
    // Lead hand stays up through the punch. The defender opens the
    // guard just enough for contact with the center of the breastplate.
    this.fist(
      -1,
      -0.136 - slide * 0.6 - 0.081 * drive - 0.115 * defend,
      0.269 + lift + 0.048 * coil - 0.034 * drive - 0.084 * defend - 0.046 * stride,
      0.315 + 0.076 * stride - 0.068 * drive - 0.074 * defend,
      idle,
    )
    const reach = idle?.reach ?? 0
    const shake = idle?.release ?? 0
    const arc = 4 * reach * (1 - reach)
    const x = 0.145 + 0.068 * coil + 0.111 * defend + 0.109 * arc + 0.095 * shake
    const y = 0.243 + lift - 0.09 * coil - 0.067 * defend + 0.046 * stride
    const z = 0.268 - 0.075 * stride - 0.067 * coil - 0.06 * defend
    // Match the height of the opponent's armor, including mixed ranks.
    const aim = 0.75 * (targetScale - 1)
    this.fist(
      1,
      x + (0.415 - x) * extend + 0.035 * follow + 0.055 * tuck,
      y +
        (0.35 + aim - y) * extend -
        0.095 * tuck +
        (0.438 + 0.014 * (idle?.scratch ?? 0) - y) * reach +
        (-0.046 + 0.018 * (idle?.flick ?? 0) - y) * shake,
      z + (0.406 - 0.12 * aim - z) * extend + (0.039 - z) * reach + (0.16 - z) * shake + 0.085 * arc,
      idle,
    )
    this.body(stride, t, idle)
  }

  private body(stride: number, t: number, idle?: IdleMotion, headRoom = 0, crownTilt = 0) {
    const g = this.grip
    this.bones[0].position = this.axes.set(g[12] * 0.001, height - g[11] * 0.001, g[13] * 0.001)
    this.bones[11].position = this.axes
    this.bones[11].setRotation(this.axes.set(0, g[8], 0))
    const breath = idle?.breath ?? 0
    this.bones[0].setScale(
      this.axes.set(size + 0.007 * breath, size + 0.009 * breath, size + 0.013 * breath),
    )
    this.bones[0].setRotation(this.axes.set(g[10], g[9] + stride * 0.1, idle?.roll ?? 0))
    this.bones[1].setRotation(
      this.axes.set(
        -0.7 * g[10] + (idle?.nod ?? 0) * (1 - 0.55 * headRoom) - 0.042 * headRoom,
        -0.68 * g[9] + (idle?.yaw ?? 0),
        (idle?.tilt ?? 0) + crownTilt,
      ),
    )
    const planted = !!idle && t < 0 && stride === 0
    this.leg(-1, stride, planted)
    this.leg(1, stride, planted)
  }
}
