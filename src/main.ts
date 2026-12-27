import type { ComputerConfig } from './ai/computer.ts'
import type { Level } from './ai/search.ts'
import type { Side } from './game/rules.ts'
import { Sound } from './audio.ts'
import { initializeLanguage, t } from './i18n/index.ts'
import { credits, element } from './ui.ts'
import { icon } from './icons.ts'
import './menu.css'

initializeLanguage()
const menu = element('menu')
const match = element('match')
const loading = element('loading')
const levels = element('levels')
const colors = element('colors')
const modes = element('modes')
const setup = element('setup')
let level: Level = 1
let side: Side = 'Amber'
let sound: Sound | undefined

function error(message: string, reason?: unknown) {
  sound?.pauseMusic()
  if (reason) console.error(reason)
  element<HTMLDialogElement>('panel').close()
  match.inert = true
  element('loadText').textContent = message
  loading.hidden = false
  element('retry').hidden = false
}

async function play(config: ComputerConfig | null) {
  menu.hidden = true
  loading.hidden = false
  match.inert = true
  match.hidden = false
  element('loadText').textContent = t.loading
  element('retry').textContent = t.reload
  // Create audio on the first start gesture and keep the song's position across matches.
  const audio = (sound ??= new Sound())
  try {
    audio.unlock()
    const session = await import('./session.ts')
    await session.start(config, audio, showMenu, error)
  } catch (e) {
    error(t.failed, e)
  }
}

function select(group: HTMLElement, index: number) {
  Array.from(group.children).forEach((button, i) =>
    button.setAttribute('aria-pressed', String(i === index)),
  )
}

function configure() {
  level = 1
  side = 'Amber'
  select(levels, 0)
  select(colors, 1)
  modes.hidden = true
  setup.hidden = false
  menu.scrollTop = 0
  element('level1').focus({ preventScroll: true })
}

function back() {
  modes.hidden = false
  setup.hidden = true
  menu.scrollTop = 0
  element('vsComputer').focus({ preventScroll: true })
}

function card(symbol: string, title: string) {
  return `<span class="art"></span><span class="caption">
    <span class="symbol">${icon(symbol)}</span>${title}${icon('chevrons')}</span>`
}

function showMenu() {
  sound?.pauseMusic()
  const returning = menu.hidden
  match.hidden = true
  menu.hidden = false
  modes.hidden = false
  setup.hidden = true
  menu.scrollTop = 0
  element('signature').innerHTML = credits()
  element('modeTitle').textContent = t.mode
  element('twoPlayers').innerHTML = card('users', t.local)
  element('vsComputer').innerHTML = card('cpu', t.versus)
  element('setupTitle').textContent = t.versus
  element('difficulty').textContent = t.difficulty
  element('faction').textContent = t.faction
  element('goesFirst').textContent = t.first
  element('play').innerHTML = t.start + icon('chevrons')
  element('back').innerHTML = icon('arrow') + t.back
  levels.replaceChildren()
  t.levels.forEach((title, i) => {
    const button = document.createElement('button')
    button.id = 'level' + (i + 1)
    const bars = '<i></i>'.repeat(i + 1) + '<i class="empty"></i>'.repeat(4 - i)
    button.innerHTML = `<b>${i + 1}</b>${title}<span aria-hidden="true">${bars}</span>`
    button.onclick = () => {
      level = (i + 1) as Level
      select(levels, i)
    }
    levels.append(button)
  })
  for (const faction of ['Cyan', 'Amber'] as const) {
    const blue = faction === 'Cyan'
    const button = element(blue ? 'blue' : 'orange')
    button.innerHTML = icon('helmet') + t.colors[faction] + icon('check')
    button.onclick = () => {
      side = faction
      select(colors, blue ? 0 : 1)
    }
  }
  if (returning) element('twoPlayers').focus({ preventScroll: true })
}

document
  .querySelectorAll<HTMLElement>('[data-icon]')
  .forEach((e) => e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon!)))
element('twoPlayers').onclick = () => play(null)
element('vsComputer').onclick = configure
element('play').onclick = () => play({ side, level })
element('back').onclick = back
element('retry').onclick = () => location.reload()
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) sound?.dispose()
})
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !menu.hidden && !setup.hidden) back()
})
showMenu()
