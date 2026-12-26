import { launch, useHammers } from './harness.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const dest = 'evidence/arena/'
await mkdir(dest, { recursive: true })
const { page, close } = await launch()
try {
  await useHammers(page)
  const joints = await page.evaluate(
    () => arenaTest.view.director.actors.get(42).body.skeleton.bones.length,
  )
  assert.equal(joints, 16)
  await page.waitForTimeout(500)
  await page.screenshot({ path: dest + 'opening.png' })
  await page.evaluate(() => {
    const { view, ui } = arenaTest
    Object.defineProperty(ui, 'paused', { configurable: true, value: true })
    const { scene, director } = view
    const actor = director.actors.get(42)
    const cam = scene.activeCamera
    cam.lowerAlphaLimit = cam.upperAlphaLimit = cam.upperBetaLimit = null
    cam.targetScreenOffset.set(0, 0)
    actor.pose(0)
    window.subject = actor
  })
  // Only the validation camera is moved. Keep the game's lighting, PBR, shadows and bloom.
  async function shot(
    name,
    yaw,
    elevation,
    height,
    center,
    width = 1200,
    pixels = 1400,
    attack = -1,
    king = false,
  ) {
    const data = await page.evaluate(
      async ({ yaw, elevation, height, center, width, pixels, attack, king }) => {
        const { engine, scene } = arenaTest.view
        const actor = window.subject
        const cam = scene.activeCamera
        actor.setKing(king)
        actor.pose(0, attack)
        actor.crown.position.copyFrom(actor.body.position)
        actor.crown.scaling.copyFrom(actor.body.scaling)
        engine.setSize(width, pixels, true)
        cam.setTarget(actor.body.position.clone().addInPlaceFromFloats(...center))
        cam.alpha = Math.PI / 2 - yaw
        cam.beta = Math.PI / 2 - elevation
        cam.radius = Math.max(1.2, height * 2.65)
        cam.fov = 2 * Math.atan(height / 2 / cam.radius)
        scene.render()
        await scene.whenReadyAsync()
        scene.render()
        return document.querySelector('canvas').toDataURL().split(',')[1]
      },
      { yaw, elevation, height, center, width, pixels, attack, king },
    )
    await writeFile(dest + name + '.png', Buffer.from(data, 'base64'))
  }
  await shot('board', 1.05, 0.43, 1.72, [0, 0.57, 0], 1728, 1152)
  await page.evaluate(() => {
    const { scene } = arenaTest.view
    const { body, plinth, crown } = window.subject
    for (const m of scene.meshes) if (![body, plinth, crown].includes(m)) m.setEnabled(false)
    body.rotation.y = 0
    scene.clearColor.set(0.15, 0.19, 0.245, 1)
  })
  await shot('three-quarter', 0.68, 0.14, 1.5, [-0.17, 0.6, 0.08], 1400, 1400)
  await shot('front', 0, 0.07, 1.55, [-0.19, 0.65, 0])
  await shot('side', -Math.PI / 2, 0.09, 1.44, [0, 0.63, 0.145], 1360, 1400)
  await shot('rear', Math.PI, 0.13, 1.55, [-0.15, 0.63, 0])
  await shot('helmet', 0.84, 0.11, 0.319, [0, 1.01, 0.024], 1400, 1200)
  await shot('armor', 0.42, 0.26, 0.568, [0, 0.827, 0], 1600, 1240)
  await shot('hammer', 0.34, 0.31, 0.55, [-0.545, 0.782, 0.305], 1440, 1152)
  await shot('king', 0.68, 0.14, 1.78, [-0.19, 0.78, 0.1], 1500, 1400, -1, true)
  await shot('windup', 1.12, 0.12, 1.96, [0, 0.88, 0.06], 1200, 1400, 0.46)
  await shot('impact', 1.3, 0.12, 1.42, [0, 0.6, 0.36], 1680, 1260, 0.615)
  await page.evaluate(() => {
    const old = window.subject
    old.body.setEnabled(false)
    old.plinth.setEnabled(false)
    const actor = (window.subject = [...arenaTest.view.director.actors.values()].find(
      (w) => w.side === 'Amber',
    ))
    actor.body.setEnabled(true)
    actor.plinth.setEnabled(true)
    actor.body.position.copyFrom(old.body.position)
    actor.plinth.position.copyFrom(old.body.position)
    actor.body.rotation.setAll(0)
  })
  await shot('amber', 0.68, 0.14, 1.5, [-0.17, 0.6, 0.08], 1400, 1400)
  await shot('amber-king', 0.68, 0.14, 1.78, [-0.19, 0.78, 0.1], 1500, 1400, -1, true)
  await page.evaluate(() => {
    const cyan = arenaTest.view.director.actors.get(42),
      amber = window.subject
    for (const w of [cyan, amber]) {
      w.body.setEnabled(true)
      w.plinth.setEnabled(true)
      w.body.position.set(w === cyan ? -0.72 : 0.72, 0, 0)
      w.plinth.position.copyFrom(w.body.position)
      w.setKing(false)
      w.pose(0)
      w.body.rotation.y = w === cyan ? 0.43 : -0.43
    }
    window.subject = cyan
  })
  await shot('pair', 0, 0.16, 1.56, [0.57, 0.6, 0], 1920, 1080)
} finally {
  await close()
}
