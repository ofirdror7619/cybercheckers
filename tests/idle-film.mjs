import { mkdir } from 'node:fs/promises'
import { launch, useHammers } from './harness.mjs'
import { gestures } from '../src/view/idle.ts'
import { startFilm, saveFilm } from './canvas-film.mjs'

const dir = 'evidence/idle/'
await mkdir(dir, { recursive: true })
const { page: p, close } = await launch()
const click = async (i) => p.mouse.click(...(await p.evaluate((i) => arenaTest.view.project(i), i)))
const ready = () => p.waitForFunction(() => arenaTest.game.phase === 'READY')
try {
  await useHammers(p)
  await ready()
  await startFilm(p)
  await p.waitForTimeout(1750)
  // Let the current gestures finish, then cue the eight clips in order.
  // This only controls which gesture gets a close-up in the review film.
  await p.evaluate(() => {
    arenaTest.view.director.idleClock.next = Infinity
  })
  await p.waitForTimeout(2950)
  for (const [index, square] of [19, 42, 21, 40, 17, 46, 23, 44].entries()) {
    await p.evaluate(
      ({ index, square }) => {
        const { view, game } = arenaTest
        const { camera: c, director: d } = view
        const w = d.actors.get(game.position.board[square].id)
        c.upperAlphaLimit = null
        c.beta = 1.245
        c.target.copyFrom(w.body.position)
        c.target.y = 0.668
        c.alpha = (w.side === 'Cyan' ? 1.26 : -1.88) + ((index % 3) - 1) * 0.305
        c.radius = 2.41
        c.fov = 0.7
        c.targetScreenOffset.set(0, 0)
        w.idle.started = d.idleClock.time + 0.13
        w.idle.action = index
        d.idleClock.occupied |= 1 << index
        d.idleClock.count++
      },
      { index, square },
    )
    await p.waitForTimeout(gestures[index].duration * 1000 + 310)
  }
  await p.evaluate(() => {
    const v = arenaTest.view
    v.director.idleClock.next = 0
    v.camera.upperAlphaLimit = -0.04
    v.camera.target.setAll(0)
    v.camera.radius = 17
    v.home()
  })
  await p.waitForTimeout(650)
  for (const [i, j] of [
    [44, 35],
    [17, 26],
    [35, 17],
  ]) {
    await click(i)
    await p.waitForTimeout(460)
    await click(j)
    await ready()
    await p.waitForTimeout(320)
  }
  await p.waitForTimeout(850)
  await saveFilm(p, 'idle', dir + 'idle.mp4')
} finally {
  await close()
}
