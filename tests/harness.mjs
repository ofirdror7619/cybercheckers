import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function launch(production = false) {
  const outDir = production ? 'dist' : '.local/validation'
  await mkdir('evidence', { recursive: true })
  await build({ mode: production ? 'production' : 'validation', logLevel: 'error', build: { outDir } })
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
    await page.waitForFunction(
      (prod) => document.querySelector('#loading').hidden && (prod || window.arenaTest),
      production,
    )
    await page.evaluate(() => document.fonts.ready)
    return {
      page,
      browser,
      close: async () => {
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
