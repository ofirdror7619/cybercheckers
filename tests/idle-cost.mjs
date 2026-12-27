// Compare the same opening in alternating builds in one Chrome tab. Pass
// the path of a saved pre-idle working tree as the first argument.
import { build, preview } from 'vite'
import { resolve } from 'node:path'
import { writeFile, mkdir } from 'node:fs/promises'
import { launch } from './harness.mjs'
import assert from 'node:assert/strict'

assert(process.argv[2], 'Supply the previous source directory')
const root = resolve(process.argv[2])
const options = { root, mode: 'validation', logLevel: 'error', build: { outDir: '.local/validation' } }
await build(options)
const previous = await preview({ ...options, preview: { port: 0, host: '127.0.0.1' } })
const { page, close } = await launch()
const urls = { before: previous.resolvedUrls.local[0], after: page.url() }
const report = []
try {
  for (const build of ['before', 'after', 'after', 'before', 'before', 'after']) {
    await page.goto(urls[build])
    if (build === 'after') await page.click('#twoPlayers')
    await page.waitForFunction(() => window.arenaTest && document.querySelector('#loading').hidden)
    await page.waitForTimeout(1200)
    const data = await page.evaluate(async () => {
      const { view, stats } = arenaTest
      const { scene, director, engine } = view
      const frame = director.frame
      let directorMs = 0,
        submitMs = 0,
        start = 0
      let draws = 0
      director.frame = function (game, ms) {
        const t = performance.now()
        frame.call(this, game, ms)
        directorMs += performance.now() - t
      }
      const times = []
      const begin = engine.onBeginFrameObservable.add(() => {
        start = performance.now()
      })
      await new Promise((resolve) => {
        let prior = performance.now()
        const hook = scene.onAfterRenderObservable.add(() => {
          const now = performance.now()
          times.push(now - prior)
          prior = now
          submitMs += now - start
          draws += stats.drawCallsCounter.current
          if (times.length >= 700) {
            scene.onAfterRenderObservable.remove(hook)
            resolve()
          }
        })
      })
      engine.onBeginFrameObservable.remove(begin)
      director.frame = frame
      const avg = (n) => +(n / times.length).toFixed(4)
      return {
        living: !!director.idleClock,
        actors: director.actors.size,
        draws: avg(draws),
        directorMs: avg(directorMs),
        submitMs: avg(submitMs),
        frameMs: avg(times.reduce((a, b) => a + b)),
        p99Ms: +times.sort((a, b) => a - b)[Math.floor(0.99 * times.length)].toFixed(2),
      }
    })
    assert.equal(data.living, build === 'after')
    assert.equal(data.actors, 24)
    console.log(build, data)
    report.push({ build, ...data })
  }
  await mkdir('evidence/idle', { recursive: true })
  await writeFile('evidence/idle/paired.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await close()
  await previous.close()
}
