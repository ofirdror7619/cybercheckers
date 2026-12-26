import { launch, useHammers } from './harness.mjs'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const { page, close } = await launch()
try {
  await useHammers(page)
  const report = await page.evaluate(() => {
    Object.defineProperty(arenaTest.ui, 'paused', { configurable: true, value: true })
    const actors = [...arenaTest.view.director.actors.values()].filter(
      (w) => w.body.skeleton.bones.length === 16,
    )
    const actor = actors[0],
      body = actor.body,
      rig = body.skeleton
    const joints = body.getVerticesData('matricesIndices')
    const v = body.position.clone(),
      local = v.clone()
    const hammer = rig.bones[4]
    actor.pose(0)
    rig.prepare(true)
    const bounds = (data, axis, filter = () => true) => {
      let min = Infinity,
        max = -Infinity
      for (let i = axis; i < data.length; i += 3)
        if (filter(i - axis)) {
          min = Math.min(min, data[i])
          max = Math.max(max, data[i])
        }
      return [min, max]
    }
    const idle = body.getPositionData(true)
    const withoutHammer = (i) => joints[(i / 3) * 4] !== 4
    const [sole, top] = bounds(idle, 1, withoutHammer)
    const [left, right] = bounds(
      idle,
      0,
      (i) => withoutHammer(i) && idle[i + 1] > 0.795 && idle[i + 1] < 0.93,
    )
    const [west, east] = bounds(actor.plinth.getVerticesData('position'), 0)
    const dimensions = { sole, top, shoulderWidth: right - left, baseDiameter: east - west }
    const runs = []
    for (const king of [false, true]) {
      actor.setKing(king)
      const r = {
        king,
        poses: 0,
        gripError: 0,
        closestHead: 1,
        closestHaft: 1,
        closestCrown: 1,
        minSpacing: 1,
        maxSpacing: 0,
        maxStretch: 0,
        maxStep: 0,
      }
      r.floorHeight = 100
      const previous = []
      let origin
      for (const phase of ['walk', 'strike', 'floor']) {
        for (let i = 0; i <= 200; i++) {
          const t = i / 200
          const progress = phase !== 'walk' ? Math.min(t / 0.22, 1) + Math.max(0, (t - 0.8) / 0.2) : t
          actor.pose(Math.sin(progress * 2 * Math.PI), phase !== 'walk' ? t : -1, phase === 'floor')
          rig.prepare(true)
          rig.computeAbsoluteMatrices(true)
          r.poses++
          const hand = (index) =>
            hammer.getLocalPositionFromAbsolute(rig.bones[index].getAbsolutePosition())
          const upper = hand(9),
            lower = hand(10)
          r.gripError = Math.max(r.gripError, Math.hypot(upper.x, upper.z), lower.length())
          r.minSpacing = Math.min(r.minSpacing, upper.y)
          r.maxSpacing = Math.max(r.maxSpacing, upper.y)
          for (const j of [2, 3, 7, 8]) {
            const b = rig.bones[j]
            r.maxStretch = Math.max(r.maxStretch, b.getScale().y)
            const now = b.getAbsolutePosition()
            if (previous[j]) r.maxStep = Math.max(r.maxStep, now.subtract(previous[j]).length())
            previous[j] = now
          }
          if (i === 120 && phase === 'strike') {
            const point = hammer.getAbsolutePositionFromLocal(v.set(0, 0.652, -0.195))
            r.impactDistance = Math.hypot(point.x, point.z - (king ? 0.835 : 0.72) * Math.SQRT2)
            r.impactHeight = point.y * body.scaling.y
          }
          // Transform actual skinned vertices into the weapon frame. Check the
          // head's box and the handle's radius, excluding the gripping hands.
          const inv = hammer.getAbsoluteMatrix().clone().invert()
          const positions = body.getPositionData(true)
          if (phase === 'floor')
            for (let j = 0; j < positions.length; j += 3)
              if (joints[(4 * j) / 3] === 4) r.floorHeight = Math.min(r.floorHeight, positions[j + 1])
          const examine = (data, royal) => {
            for (let k = 0; k < data.length; k += 3) {
              const j = royal ? -1 : joints[(k / 3) * 4]
              if (j === 4 || j === 9 || j === 10) continue
              v.set(data[k], data[k + 1], data[k + 2])
              v.constructor.TransformCoordinatesToRef(v, inv, local)
              const { x, y, z } = local
              const head = Math.max(Math.abs(x) - 0.119, Math.abs(y - 0.652) - 0.11, Math.abs(z) - 0.195)
              const haft = Math.max(
                Math.sqrt(x * x + z * z) - (y < -0.07 ? 0.037 : y > 0.46 ? 0.045 : 0.031),
                -0.085 - y,
                y - 0.55,
              )
              r.closestHead = Math.min(r.closestHead, head)
              if (royal) r.closestCrown = Math.min(r.closestCrown, haft)
              else if (haft < r.closestHaft) {
                r.closestHaft = haft
                origin = { phase, t, j }
              }
            }
          }
          examine(positions, false)
          if (king) examine(actor.crown.getPositionData(true), true)
        }
      }
      if (!king) delete r.closestCrown
      r.closestSample = origin
      runs.push(r)
    }
    return {
      dimensions,
      guards: actors.length,
      geometries: new Set(actors.map((a) => a.body.geometry)).size,
      materials: new Set(actors.map((a) => a.body.material)).size,
      crowns: new Set(actors.map((a) => a.crown.geometry)).size,
      rigs: new Set(actors.map((a) => a.body.skeleton)).size,
      influences: body.numBoneInfluencers,
      boneTextures: actors.filter((a) => a.body.skeleton.isUsingTextureForMatrices).length,
      triangles: body.getTotalIndices() / 3,
      vertices: body.getTotalVertices(),
      runs,
    }
  })
  console.dir(report, { depth: 6 })
  assert.equal(report.guards, 24)
  assert.equal(report.rigs, 24)
  assert.equal(report.influences, 1)
  assert.equal(report.boneTextures, 0)
  assert.equal(report.geometries, 1)
  assert.equal(report.materials, 2)
  assert.equal(report.crowns, 1)
  for (const r of report.runs) {
    assert(Math.abs(r.floorHeight) < 0.001)
    assert(r.gripError < 0.00001 && r.minSpacing > 0.085 && r.maxSpacing < 0.25)
    assert(r.impactDistance < 0.15 && r.impactHeight < 1.01)
    assert(r.closestHead > 0 && r.closestHaft > 0 && (!r.king || r.closestCrown > 0))
    assert(r.maxStep < 0.04 && r.maxStretch < 1.15)
  }
  await mkdir('evidence/arena', { recursive: true })
  await writeFile('evidence/arena/rig.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await close()
}
