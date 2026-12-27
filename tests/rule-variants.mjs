import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { launch } from './harness.mjs'
import { boardAt, scenarios } from './scenarios.ts'
import { coordinate, turnStart } from '../src/game/rules.ts'
import { defaultRules } from '../src/game/config.ts'
import { he } from '../src/i18n/he-IL.ts'
import { en } from '../src/i18n/en.ts'

const dir = 'evidence/rules/'
await mkdir(dir, { recursive: true })
const { page: p, browser, close } = await launch()
const root = p.url()
const report = { chrome: browser.version(), combinations: [] }
const ids = Object.keys(defaultRules)
const sq = (s) => 'ABCDEFGH'.indexOf(s[0]) + 8 * (8 - Number(s[1]))
const click = async (s) =>
  p.mouse.click(...(await p.evaluate((i) => arenaTest.view.project(i), sq(s))))
const wait = (phase) =>
  p.waitForFunction((phase) => {
    const { game, view } = arenaTest
    return game.phase === phase && view.director.revision === game.revision
  }, phase)
const ready = async (page) => {
  await page.waitForFunction(() => window.arenaTest && document.querySelector('#loading').hidden)
}
const active = async (page = p) =>
  page.evaluate(() => {
    const rules = arenaTest.game.position.rules
    if (!Object.isFrozen(rules)) throw Error('Mutable active rules')
    return rules
  })
const settingsShot = async (name) => {
  await p.mouse.move(2, 2)
  await p.waitForTimeout(300)
  await p.locator('#panel').screenshot({ path: dir + name + '.png' })
}
async function switches(page, rules, messages = he) {
  assert.equal(await page.innerText('#rulesTitle'), messages.rules.title)
  assert.equal(await page.locator('#gameRules [role=switch]').count(), ids.length)
  assert.equal(await page.locator('#gameRules input, #gameRules select').count(), 0)
  for (const id of ids) {
    const button = page.locator('#' + id)
    const enabled = rules[id]
    assert.equal(await button.getAttribute('aria-checked'), String(enabled))
    assert.equal(await button.locator('strong').textContent(), messages.rules[id].title)
    assert.equal(
      await button.locator('b').textContent(),
      enabled ? messages.rules.yes : messages.rules.no,
    )
    assert.equal(
      await button.locator('.rule-info').textContent(),
      messages.rules[id][enabled ? 'on' : 'off'],
    )
  }
}
async function guide(rules, messages = he) {
  await p.click('#guide')
  const text = await p.textContent('#content')
  const h = messages.help,
    v = messages.ruleHelp
  for (const [enabled, normal, alternate] of [
    [rules.allowFlyingQueen, h.king, v.shortQueen],
    [rules.allowFlyingQueen, h.kingJump, v.shortCapture],
    [rules.allowBackwardContinuationCapture, h.chain, v.forwardChain],
    [rules.allowBackwardContinuationCapture, h.promotion, v.forwardPromotion],
  ]) {
    assert(text.includes(enabled ? normal : alternate))
    assert(!text.includes(enabled ? alternate : normal))
  }
  assert(text.includes(h.kingChain))
  assert.equal(
    text.includes(messages.rules.allowLongRangeQueenCombos.off),
    rules.allowFlyingQueen && !rules.allowLongRangeQueenCombos,
  )
  assert.equal(
    await p.locator('#content li').count(),
    rules.allowBackwardContinuationCapture ? 3 : 0,
  )
  await p.click('#done')
}

async function configure(rules, label) {
  const old = await active()
  await click('C3')
  await wait('SELECTED')
  const before = await p.evaluate(() => [arenaTest.game.position, arenaTest.game.selected])
  await p.click('#settings')
  await switches(p, old)
  if (label === 'short-forward') await settingsShot('defaults')
  await p.selectOption('#speed', 'reduced')
  if (label === 'short-forward') {
    await p.selectOption('#combatStyle', 'hammers')
    await p.selectOption('#quality', 'balanced')
    await p.click('#effects')
    await p.click('#combatCamera')
  }
  const unrelated = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('.system-settings select, .system-settings input')].map((el) =>
        el.type === 'checkbox' ? el.checked : el.value,
      ),
    )
  const other = await unrelated()
  if (label === 'flying-both') {
    await p.click('#restoreRules')
  } else {
    for (const id of ids)
      if (old[id] !== rules[id]) {
        await p.focus('#' + id)
        await p.keyboard.press('Space')
        assert.equal(await p.innerText('#ruleMessage'), he.rules.pending)
      }
  }
  await switches(p, rules)
  assert.deepEqual(await unrelated(), other)
  assert.equal(await p.innerText('#ruleMessage'), he.rules.pending)
  await settingsShot(label)
  if (label === 'short-forward') {
    await p.setViewportSize({ width: 390, height: 844 })
    await p.locator('#done').scrollIntoViewIfNeeded()
    await p.screenshot({ path: dir + 'phone.png' })
    await p.setViewportSize({ width: 1440, height: 900 })
  }
  await p.click('#done')
  assert.deepEqual(
    await p.evaluate(() => [arenaTest.game.position, arenaTest.game.selected]),
    before,
  )
  await guide(old)
  await p.click('#settings')
  await switches(p, rules)
  assert.equal(await p.innerText('#ruleMessage'), he.rules.pending)
  await p.click('#done')
  await p.click('#restart')
  await p.click('#cancel')
  assert.deepEqual(await active(), old)
  await p.click('#restart')
  await p.click('#confirm')
  await wait('READY')
  assert.deepEqual(await active(), rules)
  await guide(rules)
  await p.click('#settings')
  assert.equal(await p.innerText('#ruleMessage'), '')
  assert.deepEqual(await unrelated(), other)
  if (label === 'short-forward') {
    await p.selectOption('#language', 'en')
    await switches(p, rules, en)
    await p.click('#done')
    await guide(rules, en)
    await p.click('#settings')
    await p.selectOption('#language', 'he-IL')
    await p.selectOption('#combatStyle', 'fists')
    await p.click('#combatCamera')
    await p.click('#effects')
  }
  await p.click('#done')
}

// Build fixtures using the actual snapshot read back after the UI restart.
// The computer checks below independently use the dev scenario URL at startup.
async function load(position) {
  const fixture = turnStart(position.board, position.side, 1, 0, 0, await active())
  await p.evaluate((pos) => arenaTest.game.reset(pos), fixture)
  await wait('READY')
}
async function rendered() {
  return p.evaluate(() => {
    const { game, view } = arenaTest
    const marks = (type) =>
      (view.markers.get(type) ?? [])
        .filter((m) => m.isEnabled())
        .map((m) => m.position.x + 3.5 + 8 * (3.5 - m.position.z))
    const bases = {},
      crowns = []
    for (const w of view.director.actors.values()) {
      if (!w.plinth.isEnabled()) continue
      const i = w.body.metadata.square
      bases[i] = w.plinth.material.name
      if (w.crown.isEnabled()) crowns.push(i)
    }
    return {
      steps: marks('step'),
      jumps: marks('jump'),
      warnings: marks('warning'),
      bases,
      crowns,
      chain: game.position.chain,
      side: game.position.side,
      burned: game.last?.burn,
      result: game.position.result,
      clock: view.director.ringSeconds,
    }
  })
}
const squares = (numbers) => numbers.map(coordinate).sort()
async function invertPreferences(rules) {
  const next = Object.fromEntries(ids.map((id) => [id, !rules[id]]))
  await p.click('#settings')
  for (const id of ids) await p.click('#' + id)
  await switches(p, next)
  await p.click('#done')
  return next
}

async function human(rules) {
  const { allowFlyingQueen: flying, allowBackwardContinuationCapture: backward } = rules
  await load(scenarios['backward-only']())
  await click('C3')
  await wait('SELECTED')
  const regular = await rendered()
  assert.deepEqual(squares(regular.steps), ['B4', 'D4'])
  assert.deepEqual(regular.jumps, [])
  await load(scenarios['king-burn']())
  const unselected = await rendered()
  assert.deepEqual(squares(unselected.warnings), flying ? ['F6'] : [])
  assert.equal(unselected.bases[sq('F6')], 'playable base')
  assert.equal(unselected.bases[sq('A3')], 'playable base')
  assert.equal(unselected.bases[sq('C3')], 'idle base')
  await click('F6')
  await wait('SELECTED')
  const queen = await rendered()
  assert(queen.clock > unselected.clock)
  assert.equal(queen.bases[sq('F6')], 'selected base')
  assert.deepEqual(
    squares(queen.steps),
    flying ? ['D4', 'D8', 'E5', 'E7', 'G5', 'G7', 'H4', 'H8'] : ['E5', 'E7', 'G5', 'G7'],
  )
  assert.deepEqual(squares(queen.jumps), flying ? ['B2'] : [])
  await p.mouse.move(0, 0)
  await p.screenshot({ path: dir + (flying ? 'flying' : 'short') + '-destinations.png' })
  await click('A3')
  await click('B4')
  await wait('READY')
  const penalty = await rendered()
  assert.equal(penalty.burned, flying ? sq('F6') : null)
  assert.equal(penalty.crowns.length, flying ? 0 : 1)
  await load(scenarios['amber-chain']())
  await click('C5')
  await click('E3')
  await wait(backward ? 'CHAIN_CAPTURE' : 'READY')
  const follow = await rendered()
  assert.deepEqual(squares(follow.jumps), backward ? ['G5'] : [])
  assert.equal(follow.side, backward ? 'Amber' : 'Cyan')
  assert.equal(follow.chain, backward ? sq('E3') : null)
  if (backward) {
    assert.equal(follow.bases[sq('E3')], 'selected base')
    assert.equal(follow.bases[sq('A7')], 'idle base')
    await p.click('#settings')
    await p.click('#allowBackwardContinuationCapture')
    await p.click('#done')
    await guide(rules)
    assert.deepEqual(await active(), rules)
    assert.deepEqual(squares((await rendered()).jumps), ['G5'])
    await click('G5')
    await wait('READY')
    await p.click('#settings')
    await p.click('#allowBackwardContinuationCapture')
    await p.click('#done')
  }
  await load(scenarios['leave-row']())
  await click('D6')
  await click('F8')
  await wait(backward ? 'CHAIN_CAPTURE' : 'READY')
  const crown = await rendered()
  assert.deepEqual(squares(crown.crowns), backward ? [] : ['F8'])
  if (backward) {
    assert.deepEqual(squares(crown.jumps), ['H6'])
    await click('H6')
    await wait('READY')
    assert.deepEqual((await rendered()).crowns, [])
  }
  // Short-range queens start next to D4 so both types can reach the same branch.
  await load(flying ? scenarios['king-chain']() : boardAt('Cyan', ['C3'], ['D4', 'G3'], ['C3']))
  await click(flying ? 'A1' : 'C3')
  await wait('SELECTED')
  assert.deepEqual(squares((await rendered()).jumps), ['E5'])
  await click('E5')
  const continues = flying && rules.allowLongRangeQueenCombos
  await wait(continues ? 'CHAIN_CAPTURE' : 'READY')
  const combo = await rendered()
  assert.deepEqual(squares(combo.jumps), continues ? ['H2'] : [])
  assert.deepEqual(combo.steps, [])
  assert.equal(combo.chain, continues ? sq('E5') : null)
  assert.equal(combo.side, continues ? 'Cyan' : 'Amber')
  await click('H2')
  await wait('READY')
  const after = await rendered()
  assert.equal(after.side, 'Amber')
  assert.deepEqual(squares(after.crowns), continues ? ['H2'] : ['E5'])
  assert.equal(sq('G3') in after.bases, !continues)

  await load(boardAt('Cyan', ['C3'], ['D4', 'F4'], ['C3']))
  await click('C3')
  await click('E5')
  await wait('CHAIN_CAPTURE')
  assert.deepEqual(squares((await rendered()).jumps), ['G3'])
  const pending = await invertPreferences(rules)
  assert.deepEqual(await active(), rules)
  await click('G3')
  await wait('GAME_OVER')
  const end = await rendered()
  assert.deepEqual(end.result, { winner: 'Cyan', reason: 'elimination' })
  assert.equal(await p.innerText('#title'), he.winner.Cyan)
  await p.click('#confirm')
  await wait('READY')
  assert.deepEqual(await active(), pending)
  await invertPreferences(pending)
  return { regular, unselected, queen, penalty, follow, crown, combo, end }
}

async function workerRestart(rules) {
  await p.click('#settings')
  await p.selectOption('#speed', 'reduced')
  await p.click('#done')
  const pending = await invertPreferences(rules)
  const requests = []
  for (const expected of [rules, pending]) {
    if (expected === pending) {
      await p.click('#restart')
      await p.click('#confirm')
      await wait('READY')
    }
    assert.deepEqual(await active(), expected)
    await click('C3')
    await click('D4')
    await p.waitForFunction(() => arenaTest.game.position.turn === 3)
    const request = await p.evaluate(() => window.queries.at(-1))
    assert.deepEqual(request.rules, expected)
    assert.equal(request.level, 3)
    requests.push(request)
  }
  await invertPreferences(pending)
  return requests
}

async function computer(rules, scenario, faction, path) {
  await p.goto(new URL('?scenario=' + scenario, root).href)
  await p.click('#vsComputer')
  await p.click('#level3')
  await p.click(faction)
  await p.click('#play')
  await ready(p)
  await p.waitForFunction(() => arenaTest.game.position.turn === 2 && !arenaTest.game.action)
  assert.deepEqual(await active(), rules)
  const result = await p.evaluate(() => ({
    searches: window.queries,
    landing: arenaTest.game.last.to,
    side: arenaTest.game.position.side,
  }))
  assert.deepEqual(result.searches, [{ rules, level: 3, path }])
  assert.equal(result.landing, path.at(-1))
  return result
}

async function persistence() {
  // Close the browser process and start another with the same disposable profile.
  const profile = await mkdtemp('.local/variant-profile-')
  for (const first of [true, false]) {
    const ctx = await chromium.launchPersistentContext(profile, {
      channel: process.env.BROWSER_CHANNEL ?? 'chrome',
      args: ['--enable-gpu'],
    })
    try {
      const page = ctx.pages()[0]
      await page.goto(root)
      await page.click('#twoPlayers')
      await ready(page)
      const off = Object.fromEntries(ids.map((id) => [id, false]))
      assert.deepEqual(await active(page), first ? defaultRules : off)
      await page.click('#settings')
      if (first) {
        for (const id of ids) await page.click('#' + id)
        await switches(page, off)
        assert.deepEqual(await active(page), defaultRules)
      } else {
        await switches(page, off)
        await page.click('#restoreRules')
        await switches(page, defaultRules)
        assert.deepEqual(await active(page), off)
        await page.click('#done')
        await page.click('#home')
        await page.click('#leave')
        await page.click('#twoPlayers')
        await ready(page)
        assert.deepEqual(await active(page), defaultRules)
      }
    } finally {
      await ctx.close()
    }
  }
}

try {
  await p.setViewportSize({ width: 1440, height: 900 })
  await p.addInitScript(() => {
    // Observe the real worker boundary without changing messages or decisions.
    window.queries = []
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (data, ...rest) {
      if (data?.position) {
        const entry = { rules: data.position.rules, level: data.level }
        window.queries.push(entry)
        this.addEventListener(
          'message',
          (event) => {
            // Playback consumes the returned array one landing at a time.
            entry.path = event.data.path.slice()
          },
          { once: true },
        )
      }
      return post.call(this, data, ...rest)
    }
  })
  assert.deepEqual(await active(), defaultRules)
  for (const [allowFlyingQueen, allowBackwardContinuationCapture, allowLongRangeQueenCombos] of [
    [false, false, true],
    [false, false, false],
    [false, true, false],
    [false, true, true],
    [true, false, true],
    [true, false, false],
    [true, true, false],
    [true, true, true],
  ]) {
    const rules = { allowFlyingQueen, allowBackwardContinuationCapture, allowLongRangeQueenCombos }
    const label =
      (allowFlyingQueen ? 'flying' : 'short') +
      (allowBackwardContinuationCapture ? '-both' : '-forward') +
      (allowLongRangeQueenCombos ? '' : '-adjacent')
    await configure(rules, label)
    const frames = await human(rules)
    const queen = await computer(
      rules,
      'king-capture',
      '#blue',
      (allowFlyingQueen ? ['A1', 'E5'] : ['A1', 'B2']).map(sq),
    )
    const combo = allowFlyingQueen
      ? await computer(
          rules,
          'king-chain',
          '#blue',
          (allowLongRangeQueenCombos ? ['A1', 'E5', 'H2'] : ['A1', 'E5']).map(sq),
        )
      : null
    const chain = await computer(
      rules,
      'amber-chain',
      '#orange',
      (allowBackwardContinuationCapture ? ['C5', 'E3', 'G5'] : ['C5', 'E3']).map(sq),
    )
    await p.click('#restart')
    await p.click('#confirm')
    await wait('READY')
    assert.deepEqual(await active(), rules)
    assert.equal(await p.evaluate(() => arenaTest.game.computer), 'Amber')
    const restart = await workerRestart(rules)
    report.combinations.push({ rules, frames, queen, combo, chain, restart })
    console.log(
      'PASS',
      label,
      'human moves, effects, help, restart, worker paths',
      queen.searches,
      combo?.searches,
      chain.searches,
    )
    await p.goto(root)
    await p.click('#twoPlayers')
    await ready(p)
    assert.deepEqual(await active(), rules)
  }
  await persistence()
  report.persistedBetweenProcesses = true
  console.log('PASS saved across Chrome restarts, restored via a new game')
  await writeFile(dir + 'browser.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await close()
}
