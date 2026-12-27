import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function launch(production = false, record = false, menu = false) {
  const outDir = production ? 'dist' : record ? '.local/validation-record' : '.local/validation'
  await mkdir('evidence', { recursive: true })
  await build({
    mode: production ? 'production' : 'validation',
    logLevel: 'error',
    build: { outDir },
  })
  const server = await preview({
    logLevel: 'error',
    build: { outDir },
    preview: { port: 0, host: '127.0.0.1' },
  })
  let browser
  const errors = []
  try {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL ?? 'chrome',
      args: ['--enable-gpu', '--enable-precise-memory-info'],
    })
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      recordVideo: record ? { dir: '.local/replays', size: { width: 1920, height: 1080 } } : undefined,
      hasTouch: true,
      deviceScaleFactor: 1,
    })
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => {
      errors.push(String(e))
      console.error(e)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.error(m.text())
        errors.push(m.text())
      }
    })
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForSelector('#twoPlayers:visible')
    if (!menu) {
      await page.click('#twoPlayers')
      await page.waitForFunction(
        (prod) => document.querySelector('#loading').hidden && (prod || window.arenaTest),
        production,
      )
    }
    await page.evaluate(() => document.fonts.ready)
    return {
      page,
      browser,
      close: async () => {
        await page.context().close()
        await browser.close()
        await server.close()
        assert.deepEqual(errors, [])
      },
    }
  } catch (e) {
    await browser?.close()
    await server.close()
    throw e
  }
}

// Keep the original hammer-specific visual and audio regressions intact.
export async function useHammers(page) {
  await page.click('#settings')
  await page.selectOption('#combatStyle', 'hammers')
  await page.click('#done')
  await page.waitForFunction(() => arenaTest.view.director.revision === arenaTest.game.revision)
}

export async function freeze(p, stage, t) {
  // Inspect a real rendered frame before compositor screenshot overhead advances playback.
  return p.evaluate(
    ([stage, t]) =>
      new Promise((resolve, reject) => {
        const { game: g, view: v, ui } = arenaTest
        const timeout = setTimeout(
          () => reject(Error('Missed ' + stage + ' ' + t + ' in ' + g.phase)),
          4200,
        )
        const hook = v.scene.onAfterRenderObservable.add(() => {
          if (g.phase !== stage || g.progress < t) return
          v.scene.onAfterRenderObservable.remove(hook)
          clearTimeout(timeout)
          Object.defineProperty(ui, 'paused', { configurable: true, value: true })
          const action = g.action
          const attacker = v.director.actors.get(g.position.board[action.from].id)
          const rig = attacker.body.skeleton
          const local = attacker.body.position.clone().set(0, 0.652, 0)
          const head = attacker.unarmed
            ? rig.bones[10].getAbsolutePositionFromLocal(local.set(-0.03, 0, 0), attacker.body)
            : rig.bones[4].getAbsolutePositionFromLocal(local, attacker.body)
          const victim =
            stage === 'CAPTURE_ANIMATION'
              ? v.director.actors.get(g.position.board[action.victim].id)
              : null
          const effects = v.director.effects
          resolve({
            t: g.progress,
            side: g.position.side,
            locked: g.locked,
            crown: attacker.crown.isEnabled(),
            height: attacker.body.scaling.y,
            hammer: rig.bones[4].getScale().x,
            head: [head.x, head.y, head.z],
            dist: victim
              ? Math.hypot(head.x - victim.body.position.x, head.z - victim.body.position.z)
              : null,
            sparks: effects.sparks.getActiveCount(),
            flame: effects.flame.getActiveCount(),
            smoke: effects.smoke.getActiveCount(),
          })
        })
      }),
    [stage, t],
  )
}
export const resume = (p) =>
  p.evaluate(() => {
    delete arenaTest.ui.paused
  })
