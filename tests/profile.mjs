import { endgame, moveIndices } from './endgame.mjs'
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
  for (const [preset, fire, attack = false, late = false] of [
    ['high', false],
    ['high', true],
    ['balanced', true],
    ['high', false, true],
    ['high', false, false, true],
  ]) {
    const run = await page.evaluate(
      async ([preset, fire, attack, moves]) => {
        const { view, stats, game } = arenaTest
        const { scene, engine, director } = view
        const fx = director.effects
        const gl = document.querySelector('canvas').getContext('webgl2')
        const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
        view.setQuality(preset)
        // Compare the same fitted field of view as the approved baseline.
        view.scale(1 / view.zoom)
        let replays = 0
        if (attack) {
          // C3-D4, B6-C5. Repeat D4xB6 from the identical 24-piece position.
          for (const square of [42, 35, 17, 26]) {
            game.choose(square)
            if (game.action) game.finish()
          }
        }
        const opening = game.position
        const replay = () => {
          game.reset(opening)
          game.choose(35)
          if (!game.choose(17) || game.phase !== 'CAPTURE_ANIMATION') throw Error('Missing capture')
        }
        if (fire) fx.set(-0.5, -0.5, 1, true, true)
        const rendered = () =>
          new Promise((resolve) => scene.onAfterRenderObservable.addOnce(() => resolve()))
        if (moves) {
          game.reset()
          game.speed = 'reduced'
          await rendered()
          for (const [from, to] of moves) {
            if (game.selected !== from) game.choose(from)
            if (!game.choose(to)) throw Error('Bad replay at ' + from)
            while (game.locked) await rendered()
          }
          game.speed = 'cinematic'
        }
        const warm = performance.now()
        if (attack) replay()
        while (attack ? game.locked : performance.now() - warm < 1600) await rendered()
        if (attack) {
          game.reset(opening)
          await rendered()
          replay()
        }
        const bytes = () => performance.memory?.usedJSHeapSize ?? null
        const body = director.actors.get(42).body
        // Only the material's sampled 2D maps. Shared resources are counted once.
        const maps = [...new Set(body.material.getActiveTextures().filter((t) => !t.isCube))]
        const textures = maps.map((t) => {
          let { width, height } = t.getSize()
          let pixels = width * height
          const internal = t.getInternalTexture()
          while (internal.generateMipMaps && (width > 1 || height > 1)) {
            width = Math.max(1, width >> 1)
            height = Math.max(1, height >> 1)
            pixels += width * height
          }
          return {
            name: t.name,
            ...t.getSize(),
            rgba8Bytes: pixels * 4,
          }
        })
        const result = {
          preset,
          fire,
          attack,
          late: !!moves,
          damage: director.damage?.counts,
          dimensions: [engine.getRenderWidth(), engine.getRenderHeight()],
          warriors: [...director.actors.values()].filter((w) => w.body.isEnabled()).length,
          shadows: scene.shadowsEnabled,
          cyanBodyTriangles: body.getTotalIndices() / 3,
          textures,
          gpuTimerAvailable: !!timer,
          heapStart: bytes(),
        }
        const times = [],
          draws = [],
          triangles = [],
          particles = []
        const cpu = [],
          gpu = []
        const start = performance.now()
        let previous = start,
          begin = 0,
          query,
          pending = false
        const before = engine.onBeginFrameObservable.add(() => {
          if (timer && pending && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
            if (!gl.getParameter(timer.GPU_DISJOINT_EXT))
              gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
            gl.deleteQuery(query)
            pending = false
          }
          if (timer && !pending && times.length % 10 === 0) {
            query = gl.createQuery()
            gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
          }
          begin = performance.now()
        })
        await new Promise((resolve) => {
          const hook = scene.onAfterRenderObservable.add(() => {
            const current = performance.now()
            cpu.push(current - begin)
            if (timer && !pending && times.length % 10 === 0) {
              gl.endQuery(timer.TIME_ELAPSED_EXT)
              pending = true
            }
            times.push(current - previous)
            previous = current
            draws.push(stats.drawCallsCounter.current)
            triangles.push(scene.getActiveIndices() / 3)
            particles.push(
              fx.flame.getActiveCount() + fx.smoke.getActiveCount() + fx.sparks.getActiveCount(),
            )
            if (attack && !game.locked && ++replays < 5) replay()
            if (attack ? replays === 5 : current - start > 8000) {
              scene.onAfterRenderObservable.remove(hook)
              resolve()
            }
          })
        })
        engine.onBeginFrameObservable.remove(before)
        if (pending) gl.deleteQuery(query)
        result.heapEnd = bytes()
        fx.stop(true)
        times.shift()
        times.sort((a, b) => a - b)
        const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length
        const round = (n) => Math.round(n * 100) / 100
        return {
          ...result,
          frames: times.length,
          replays,
          cpuSubmitMs: round(avg(cpu)),
          gpuMs: gpu.length ? round(avg(gpu)) : null,
          gpuSamples: gpu.length,
          frameMs: round(avg(times)),
          p99Ms: round(times[Math.floor(times.length * 0.99)]),
          fps: round(1000 / avg(times)),
          low1: round(1000 / avg(times.slice(-Math.ceil(times.length * 0.01)))),
          draws: round(avg(draws)),
          triangles: round(avg(triangles)),
          activeParticles: round(avg(particles)),
        }
      },
      [preset, fire, attack, late ? endgame.map(moveIndices) : null],
    )
    console.log(run)
    assert.equal(run.warriors, late ? 6 : 24)
    assert(run.draws > (late ? 20 : 50) && run.triangles > 100000 && run.shadows && run.frames > 1)
    if (fire) assert(run.activeParticles > 20)
    report.runs.push(run)
  }
  await writeFile(process.argv[2] ?? 'evidence/profile.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await close()
}
