// Studio renders of the playable rigs. Run when changing their art or materials.
import { launch, useHammers } from './harness.mjs'
import { writeFile } from 'node:fs/promises'
const { page, close } = await launch()
try {
  await useHammers(page)
  for (const side of ['Cyan', 'Amber']) {
    const encoded = await page.evaluate(async (side) => {
      Object.defineProperty(arenaTest.ui, 'paused', { configurable: true, value: true })
      const { scene, engine, director } = arenaTest.view
      const actor = [...director.actors.values()].find((a) => a.side === side)
      const body = actor.body
      const cam = scene.activeCamera
      const sign = side === 'Cyan' ? 1 : -1
      for (const m of scene.meshes) m.setEnabled(false)
      for (const p of scene.particleSystems) p.stop()
      body.setEnabled(true)
      body.rotation.set(0, 0, 0)
      body.position.set(0, 0, 0)
      actor.pose(0)
      const rig = body.skeleton
      rig.bones[1].setRotation(body.position.clone().set(0.095, -sign * 0.11, 0))
      engine.setSize(1024, 1024, true)
      cam.lowerAlphaLimit = cam.upperAlphaLimit = cam.upperBetaLimit = null
      cam.targetScreenOffset.set(0, 0)
      cam.target.set(0, 0.962, 0.012)
      cam.alpha = Math.PI / 2 - sign * 0.63
      cam.beta = Math.PI / 2 - 0.082
      cam.radius = 1.31
      cam.fov = 2 * Math.atan(0.407 / 2 / cam.radius)
      // A narrow grazing reflection and cool fill preserve the shape of the metal.
      const [, key, rim] = scene.lights
      scene.lights[0].intensity = 0.16
      scene.shadowsEnabled = false
      key.direction.set(sign * 0.29, -0.81, -0.62)
      key.intensity = 1.87
      rim.direction.set(-sign * 0.98, -0.04, 0.74)
      rim.intensity = 4.62
      if (sign > 0) rim.diffuse.set(0.2, 0.68, 1)
      else rim.diffuse.set(1, 0.36, 0.09)
      body.material.emissiveIntensity = 1.69
      body.material.environmentIntensity = 1.24
      scene.getGlowLayerByName('bloom').intensity = 0.67
      scene.render()
      const bg = director.effects.halo
      const map = new body.material.emissiveTexture.constructor('studio', 1024, scene, false)
      const g = map.getContext()
      const halo = g.createRadialGradient(490 + sign * 98, 420, 68, 480, 480, 602)
      halo.addColorStop(0, sign === 1 ? '#2aadcc' : '#de641b')
      halo.addColorStop(0.67, sign === 1 ? '#073853' : '#582109')
      halo.addColorStop(1, '#010710')
      g.fillStyle = halo
      g.fillRect(0, 0, 1024, 1024)
      let seed = 2254
      const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
      for (let i = 0; i < 1800; i++) {
        const x = random() * 1024,
          y = random() * 1024
        const r = i < 740 ? random() * 86 + 42 : random() ** 6 * 5 + 0.3
        const glow = g.createRadialGradient(x, y, 0, x, y, r)
        glow.addColorStop(0, i < 740 ? '#00040e26' : 'white')
        glow.addColorStop(0.4, i < 740 ? '#00040e18' : sign === 1 ? '#69dfff' : '#ffa041')
        glow.addColorStop(1, '#00000000')
        g.fillStyle = glow
        g.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
      map.update()
      const m = bg.material
      m.opacityTexture = null
      m.emissiveTexture = map
      m.emissiveColor.set(0, 0, 0)
      m.alphaMode = 2
      m.alpha = 1
      m.backFaceCulling = false
      bg.position.setAll(0)
      const center = cam.target.scale(2).subtract(cam.position)
      const right = cam.getDirection(center.clone().set(1, 0, 0)).scale(0.412)
      const up = cam.getDirection(center.clone().set(0, 1, 0)).scale(0.412)
      const pts = []
      for (const [x, y] of [
        [1, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
      ])
        pts.push(...center.add(right.scale(x)).add(up.scale(y)).asArray())
      bg.setVerticesData('position', pts)
      bg.setEnabled(true)
      bg.alwaysSelectAsActiveMesh = true
      scene.render()
      await scene.whenReadyAsync()
      scene.render()
      return document.querySelector('canvas').toDataURL('image/webp', 0.965).split(',')[1]
    }, side)
    await writeFile('public/' + side.toLowerCase() + '.webp', Buffer.from(encoded, 'base64'))
  }
} finally {
  await close()
}
