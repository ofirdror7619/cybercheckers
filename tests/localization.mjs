import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { launch } from './harness.mjs'
import { en } from '../src/i18n/en.ts'
import { he } from '../src/i18n/he-IL.ts'
import { opening, legal } from '../src/game/rules.ts'

const { page: p, browser, close } = await launch()
const checks = []
const pass = (note) => {
  checks.push(note)
  console.log('PASS', note)
}
const shot = (name) => p.screenshot({ path: 'evidence/' + name + '.png' })
const frame = () =>
  p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const size = async (width, height) => {
  await p.setViewportSize({ width, height })
  await frame()
}
const press = (key) => p.keyboard.press(key)
const click = async (index) =>
  p.mouse.click(...(await p.evaluate((i) => arenaTest.view.project(i), index)))
const state = () => p.evaluate(() => [arenaTest.game.position, arenaTest.game.selected])
const ready = () => p.waitForFunction(() => arenaTest.game.phase === 'READY')
async function checkGuide(messages) {
  assert.equal(await p.textContent('#title'), messages.guide)
  const content = await p.textContent('#content')
  for (const text of Object.values(messages.help).flat()) assert(content.includes(text), text)
  assert.deepEqual(await p.locator('#content li').allTextContents(), messages.help.promotionCases)
}
const viewportSizes = [
  [320, 568],
  [360, 640],
  [390, 844],
  [768, 1024],
  [844, 390],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
]
const defaultLang = async () => {
  assert.deepEqual(
    await p.evaluate(() => [document.documentElement.lang, document.documentElement.dir]),
    ['he-IL', 'rtl'],
  )
}
async function layout() {
  const result = await p.evaluate(() => {
    const errors = []
    const nodes = (s) => [...document.querySelectorAll(s)]
    const text = [
      document.body.innerText,
      ...nodes('[aria-label],[title]').flatMap((n) => [n.title, n.getAttribute('aria-label')]),
    ].join(' ')
    const english = text
      .replaceAll('CYBERCHECKERS', '')
      .replace(/[A-H][1-8]/g, '')
      .match(/[a-zA-Z]+/g)
    if (english) errors.push(english.join(' '))
    for (const el of nodes(
      'nav, .player, .stats, .info, #message, #turn, #panel, #content, #panel label, button, h1, select',
    )) {
      if (!el.getClientRects().length) continue
      if (el.scrollWidth > el.clientWidth + 1)
        errors.push('Overflow ' + (el.id || el.className || el.tagName))
      const r = el.getBoundingClientRect()
      if (r.left < -1 || r.right > innerWidth + 1) errors.push('Clipped ' + (el.id || el.tagName))
    }
    const boxes = nodes('.brand,nav,#turn,.player,.hints,#message,#rotate,#reset').filter(
      (el) => el.offsetWidth,
    )
    for (const [i, a] of boxes.entries()) {
      const x = a.getBoundingClientRect()
      for (const b of boxes.slice(i + 1)) {
        const y = b.getBoundingClientRect()
        if (x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom)
          errors.push('Overlap ' + (a.id || a.className) + ' with ' + (b.id || b.className))
      }
    }
    return errors
  })
  assert.deepEqual(result, [], JSON.stringify(p.viewportSize()) + ' ' + JSON.stringify(result))
}

// Read the visible front arcs in two real frames. Sampling both tracks
// detects motion even if average brightness stays constant.
async function compareRings(selected = null) {
  const [position] = await state()
  const samples = await p.evaluate(async () => {
    const { view, game } = arenaTest
    const gl = document.querySelector('canvas').getContext('webgl2')
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const bytes = new Uint8Array(w * h * 4)
    const viewport = view.camera.viewport.toGlobal(w, h)
    const read = () =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('No ring samples')), 3000)
        view.scene.onAfterRenderObservable.addOnce(() => {
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
          const matrix = view.scene.getTransformMatrix()
          const pixels = {}
          game.position.board.forEach((piece, i) => {
            if (!piece) return
            const origin = view.director.actors.get(piece.id).plinth.position
            const arc = (pixels[i] = [])
            for (const radius of [0.291, 0.356, 0.369]) {
              for (let j = -26; j <= 26; j++) {
                const point = new origin.constructor(
                  origin.x + radius * Math.sin(j / 25),
                  0.076,
                  origin.z - radius * Math.cos(j / 25),
                )
                const screen = origin.constructor.Project(
                  point,
                  matrix.constructor.IdentityReadOnly,
                  matrix,
                  viewport,
                )
                const at = 4 * ((h - 1 - Math.floor(screen.y)) * w + Math.floor(screen.x))
                arc.push(bytes[at] + bytes[at + 1] + bytes[at + 2])
              }
            }
          })
          clearTimeout(timeout)
          resolve(pixels)
        })
      })
    const first = await read()
    await new Promise((resolve) => setTimeout(resolve, 460))
    const second = await read()
    return Object.entries(first).map(([i, arc]) => ({
      square: Number(i),
      change: Math.round(arc.reduce((sum, v, j) => sum + Math.abs(v - second[i][j]), 0) / arc.length),
    }))
  })
  assert.equal(samples.length, 24)
  for (const { square, change } of samples) {
    const active = legal(position, square).length > 0
    assert(
      active ? change > 18 : change < 6,
      'Unexpected motion on ' + square + ' (delta ' + change + ')',
    )
  }
  assert.equal((await state())[1], selected)
  return samples
}

const report = { checks, viewportSizes }
try {
  await defaultLang()
  assert.equal(await p.innerText('#who'), he.who.Cyan)
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument')
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#who' })
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
  assert(fonts.some((f) => f.isCustomFont && f.familyName === 'Heebo' && f.glyphCount > 8))
  report.fonts = fonts
  await cdp.detach()
  const original = await p.evaluate(() => [0, 7, 56, 63].map((i) => arenaTest.view.project(i)))
  assert(original[0][0] < original[1][0] && original[0][1] < original[2][1])
  await layout()
  // Hold the existing idle skeletons still. A foreground hammer overlaps the H2 band.
  await p.click('#settings')
  await p.selectOption('#speed', 'reduced')
  await p.click('#done')
  await frame()
  report.opening = await compareRings()
  await click(42)
  await frame()
  report.selected = await compareRings(42)
  await press('Escape')
  pass(
    'Hebrew default, local font, unchanged coordinates, only playable rings rotate, including selection',
  )
  await p.locator('canvas').focus()
  await press('Enter')
  const announcement = await p.textContent('#sr')
  assert(
    announcement.includes(he.man.Cyan) && announcement.includes('C3') && announcement.includes('D4'),
  )
  const before = await state()
  await p.click('#settings')
  await p.selectOption('#language', 'en')
  assert.equal(await p.getAttribute('html', 'dir'), 'ltr')
  assert.equal(await p.textContent('#title'), en.settings)
  assert.equal(await p.innerText('#message'), en.destination)
  assert.equal(await p.getAttribute('#guide', 'title'), en.guide)
  assert.equal(await p.getAttribute('#rotate', 'aria-label'), en.rotate)
  assert.deepEqual(await state(), before)
  assert.deepEqual(
    await p.evaluate(() => [0, 7, 56, 63].map((i) => arenaTest.view.project(i))),
    original,
  )
  await p.click('#done')
  await p.click('#guide')
  await checkGuide(en)
  await p.click('#done')
  assert.deepEqual(await state(), before)
  await p.reload()
  await p.click('#twoPlayers')
  await p.waitForFunction(() => window.arenaTest && document.querySelector('#loading').hidden)
  assert.equal(await p.getAttribute('html', 'lang'), 'en')
  await p.click('#settings')
  await p.selectOption('#language', 'he-IL')
  await p.click('#done')
  await defaultLang()
  pass(
    'Keyboard announcement, English switch and persistence, language changes preserve state and projection',
  )

  for (const [w, h] of viewportSizes) {
    await size(w, h)
    assert(await p.isHidden('#drag'))
    assert(await p.isDisabled('#reset'))
    assert.equal(await p.innerText('#rotateText'), he.rotate)
    await layout()
    await p.click('#rotate')
    assert(await p.isVisible('#drag'))
    assert(await p.isDisabled('#reset'))
    await layout()
    if (w === 390) {
      await p
        .locator('#rotate')
        .evaluate((button) => Promise.all(button.getAnimations().map((animation) => animation.finished)))
      await shot('mobile-rotate')
    }
    await p.click('#rotate')
    await layout()
    for (const id of ['guide', 'settings', 'restart']) {
      await p.click('#' + id)
      await layout()
      if (w === 1440) await shot('he-' + id)
      if (id === 'guide') {
        await checkGuide(he)
        await p.locator('#promotionTitle').evaluate((el) => el.scrollIntoView({ block: 'start' }))
        await layout()
        if (w === 1440) await shot('he-kings')
        if (w === 390) await shot('he-mobile-kings')
        await p.evaluate(() => {
          const panel = document.querySelector('#panel')
          panel.scrollTop = panel.scrollHeight
        })
        await layout()
        await p.click('#done')
        assert(await p.isHidden('#panel'))
        continue
      }
      if (w === 390 && id === 'settings') await shot('he-mobile-settings')
      await p.keyboard.press('Escape')
    }
  }
  pass('HUD, help, settings, restart, labels and tooltips in Hebrew at ten viewport sizes')
  await size(1366, 768)
  await p.click('#restart')
  await p.click('#confirm')
  await ready()
  await p.click('#rotate')
  await click(42)
  await click(35)
  await p.waitForFunction(() => arenaTest.game.phase === 'MOVE_ANIMATION')
  assert(await p.isDisabled('#rotate'))
  assert(await p.isHidden('#drag'))
  const position = await state()
  const camera = await p.evaluate(() => arenaTest.view.project(0))
  await p.mouse.move(550, 420)
  await p.mouse.down()
  await p.mouse.move(750, 430)
  await p.mouse.up()
  await p.mouse.wheel(0, 100)
  await press('ArrowRight')
  await press('Enter')
  assert.deepEqual(await state(), position)
  assert.deepEqual(await p.evaluate(() => arenaTest.view.project(0)), camera)
  await ready()
  assert(await p.isVisible('#drag'))
  await click(17)
  await click(26)
  await ready()
  for (const [w, h] of viewportSizes) {
    await size(w, h)
    assert.equal(await p.innerText('#message'), he.warning)
    await layout()
  }
  await p.click('#restart')
  await p.click('#confirm')
  await ready()
  await frame()
  assert.deepEqual(await state(), [opening(), null])
  assert.equal(await p.getAttribute('#rotate', 'aria-pressed'), 'false')
  assert(await p.isHidden('#drag'))
  assert(await p.isDisabled('#reset'))
  await p.click('#settings')
  await p.selectOption('#speed', 'reduced')
  await p.click('#done')
  await compareRings()
  await click(42)
  await click(35)
  await ready()
  report.amber = await compareRings()
  pass('Locked pointer, wheel and keyboard, warning layout and ring reset after starting over')

  await p.evaluate(() => {
    arenaTest.game.drawLimit = 1
  })
  await click(17)
  await click(26)
  await p.waitForFunction(() => arenaTest.game.phase === 'GAME_OVER')
  assert.equal(await p.innerText('#title'), he.winner.Draw)
  await layout()
  await shot('he-draw')
  pass('Hebrew draw result using a test-only one-turn draw limit')
  const noScript = await browser.newPage({ javaScriptEnabled: false })
  await noScript.goto(p.url())
  assert.equal(await noScript.innerText('noscript'), he.noScript)
  await noScript.close()
  const failure = await browser.newPage()
  await failure.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes('webgl') ? null : get.call(this, type, ...args)
    }
  })
  await failure.goto(p.url())
  await failure.click('#twoPlayers')
  await failure.waitForSelector('#retry:visible')
  assert.equal(await failure.innerText('#loadText'), he.failed)
  assert.equal(await failure.innerText('#retry'), he.reload)
  await failure.close()
  pass('Localized no-script fallback and startup failure with WebGL unavailable')
  await writeFile('evidence/localization.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await close()
}
