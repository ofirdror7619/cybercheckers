import { launch } from './harness.mjs'
import { writeFile } from 'node:fs/promises'
import { cpus, release, totalmem } from 'node:os'
import assert from 'node:assert/strict'

const { page, browser, close } = await launch()
const report = {
  platform: process.platform,
  os: release(),
  cpu: cpus()[0].model,
  ramGiB: Math.round(totalmem() / 2 ** 30),
  chrome: browser.version(),
  runs: [],
}
try {
  report.renderer = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
  })
  for (const [preset, fire] of [
    ['high', false],
    ['high', true],
    ['balanced', true],
  ]) {
    const run = await page.evaluate(
      async ([preset, fire]) => {
        const { view, stats } = arenaTest
        const { scene, engine, director } = view
        const fx = director.effects
        view.setQuality(preset)
        if (fire) fx.set(-0.5, -0.5, 1, true, true)
        const rendered = () =>
          new Promise((resolve) => scene.onAfterRenderObservable.addOnce(() => resolve()))
        const start = performance.now()
        while (performance.now() - start < 1600) await rendered()
        const bytes = () => performance.memory?.usedJSHeapSize ?? null
        const result = {
          preset,
          fire,
          dimensions: [engine.getRenderWidth(), engine.getRenderHeight()],
          warriors: [...director.actors.values()].filter((w) => w.body.isEnabled()).length,
          shadows: scene.shadowsEnabled,
          heapStart: bytes(),
        }
        const times = [],
          draws = [],
          triangles = [],
          particles = []
        let previous = performance.now()
        await new Promise((resolve) => {
          const hook = scene.onAfterRenderObservable.add(() => {
            const current = performance.now()
            times.push(current - previous)
            previous = current
            draws.push(stats.drawCallsCounter.current)
            triangles.push(scene.getActiveIndices() / 3)
            particles.push(
              fx.flame.getActiveCount() + fx.smoke.getActiveCount() + fx.sparks.getActiveCount(),
            )
            if (current - start > 9600) {
              scene.onAfterRenderObservable.remove(hook)
              resolve()
            }
          })
        })
        result.heapEnd = bytes()
        fx.stop(true)
        times.shift()
        times.sort((a, b) => a - b)
        const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length
        const round = (n) => Math.round(n * 100) / 100
        return {
          ...result,
          frames: times.length,
          frameMs: round(avg(times)),
          p99Ms: round(times[Math.floor(times.length * 0.99)]),
          fps: round(1000 / avg(times)),
          low1: round(1000 / avg(times.slice(-Math.ceil(times.length * 0.01)))),
          draws: round(avg(draws)),
          triangles: round(avg(triangles)),
          activeParticles: round(avg(particles)),
        }
      },
      [preset, fire],
    )
    console.log(run)
    assert.equal(run.warriors, 24)
    assert(run.draws > 50 && run.triangles > 100000 && run.shadows && run.frames > 1)
    if (fire) assert(run.activeParticles > 20)
    report.runs.push(run)
  }
  await writeFile('evidence/profile.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await close()
}
