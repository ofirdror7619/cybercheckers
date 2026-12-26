import { launch } from './harness.mjs'
import { gestures } from '../src/view/idle.ts'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const dir = 'evidence/idle/'
await mkdir(dir, { recursive: true })
const { page, close } = await launch()
try {
  await page.screenshot({ path: dir + 'opening.png' })
  // Use the live render loop with no simulated time or input.
  const report = await page.evaluate(
    async (names) => {
      const { view, game } = arenaTest
      const d = view.director,
        actors = [...d.actors.values()]
      const initial = JSON.stringify(game.position)
      const records = actors.map((w) => ({
        square: w.body.metadata.square,
        side: w.side,
        period: (2 * Math.PI) / w.idle.rate,
        phase: w.idle.phase,
        intensity: w.idle.strength,
        starts: [],
        low: 10,
        high: -10,
      }))
      const last = actors.map(() => -1)
      const counts = Object.fromEntries(names.map((name) => [name, 0]))
      let frames = 0,
        peak = 0,
        nextSample = 0,
        poses = 0,
        extent = 0,
        drift = 0,
        duplicates = 0
      const start = performance.now()
      await new Promise((resolve) => {
        const hook = view.scene.onAfterRenderObservable.add(() => {
          const wall = (performance.now() - start) / 1000
          frames++
          let mask = 0,
            n = 0
          for (let i = 0; i < actors.length; i++) {
            const actor = actors[i],
              m = actor.idle,
              r = records[i]
            const y = actor.body.skeleton.bones[0].position.y
            r.low = Math.min(y, r.low)
            r.high = Math.max(y, r.high)
            if (m.action >= 0) {
              if (mask & (1 << m.action)) duplicates++
              mask |= 1 << m.action
              n++
              if (last[i] !== m.action) {
                const name = names[m.action]
                r.starts.push([+wall.toFixed(2), name])
                counts[name]++
              }
            }
            last[i] = m.action
            const x = (r.square % 8) - 3.5,
              z = 3.5 - Math.floor(r.square / 8)
            for (const mesh of [actor.body, actor.plinth])
              drift = Math.max(
                drift,
                Math.abs(mesh.position.x - x),
                Math.abs(mesh.position.z - z),
                Math.abs(mesh.position.y),
              )
            if (wall >= nextSample && (m.action >= 0 || i === nextSample % 24)) {
              // Actual skinned vertices in the board plane.
              const p = actor.body.getPositionData(true)
              const a = Math.cos(actor.body.rotation.y),
                b = Math.sin(actor.body.rotation.y)
              for (const index of actor.body.getIndices()) {
                const j = index * 3
                extent = Math.max(
                  extent,
                  Math.abs(a * p[j] + b * p[j + 2]),
                  Math.abs(a * p[j + 2] - b * p[j]),
                )
              }
              poses++
            }
          }
          if (wall >= nextSample) nextSample++
          peak = Math.max(peak, n)
          if (wall >= 180) {
            view.scene.onAfterRenderObservable.remove(hook)
            resolve()
          }
        })
      })
      return {
        duration: (performance.now() - start) / 1000,
        frames,
        peak,
        duplicates,
        counts,
        drift,
        poses,
        extent,
        sameBoard: initial === JSON.stringify(game.position) && game.selected === null,
        records,
      }
    },
    gestures.map((g) => g.name),
  )
  await page.screenshot({ path: dir + 'three-minutes.png' })
  await writeFile(dir + 'watch.json', JSON.stringify(report, null, 2) + '\n')
  const { records, ...totals } = report
  console.log(totals)
  assert.equal(records.length, 24)
  assert(
    report.peak <= 3 &&
      !report.duplicates &&
      report.sameBoard &&
      report.drift === 0 &&
      report.extent < 0.5,
  )
  assert.equal(new Set(records.map((r) => r.period)).size, 24)
  assert(Object.values(report.counts).every((n) => n > 0))
  for (const r of records) {
    assert(r.high - r.low > 0.007 && r.starts.length > 1)
    for (let i = 1; i < r.starts.length; i++) {
      assert.notEqual(r.starts[i][1], r.starts[i - 1][1])
      assert(r.starts[i][0] - r.starts[i - 1][0] >= 8)
    }
  }
} finally {
  await close()
}
