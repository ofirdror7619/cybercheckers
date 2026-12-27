import { icon } from './icons.ts'
import cyberspellLogo from '../reference/Cyberspell Transparent Logo.png'
import { language, setLanguage, squareName, t } from './i18n/index.ts'
import type { Side } from './game/rules.ts'
import type { Match, Speed } from './game/match.ts'
import type { Renderer, Quality } from './view/renderer.ts'
import type { Sound } from './audio.ts'
import type { ComputerConfig } from './ai/computer.ts'
import { defaultRules, type GameRules } from './game/config.ts'
import { readRules, saveRules } from './rule-preferences.ts'

type Navigation = { config: ComputerConfig | null; restart: () => void; menu: () => void }

export function element<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}

export function credits() {
  return `<span class="credits" dir="auto">
    <span>${t.credit}</span>
    <span class="music-credit">${t.musicCredit}<img src="${cyberspellLogo}" alt="Cyberspell" lang="en" width="2172" height="724"></span>
  </span>`
}

const sides: Side[] = ['Cyan', 'Amber']

function label(id: string, name: string, title = name) {
  const e = element(id)
  e.setAttribute('aria-label', name)
  e.title = title
}

function help({
  allowFlyingQueen,
  allowLongRangeQueenCombos,
  allowBackwardContinuationCapture,
}: GameRules) {
  const h = t.help
  const variant = t.ruleHelp
  const queenCapture = allowFlyingQueen
    ? h.kingJump + (allowLongRangeQueenCombos ? '' : ' ' + t.rules.allowLongRangeQueenCombos.off)
    : variant.shortCapture
  const promotion = allowBackwardContinuationCapture
    ? `<p>${h.promotion}</p><ul>${h.promotionCases.map((example) => `<li><p>${example}</p></li>`).join('')}</ul>`
    : `<p>${variant.forwardPromotion}</p>`
  return `<p>${h.intro} ${h.victory}</p>
    <h3>${h.moveTitle}</h3><p>${h.select}</p><p>${h.move}</p>
    <h3>${h.jumpTitle}</h3><p>${h.jump}</p>
    <h3>${h.chainTitle}</h3><p>${allowBackwardContinuationCapture ? h.chain : variant.forwardChain}</p><p>${h.path}</p>
    <h3 class="hot">${icon('flame')}${h.burnTitle}</h3><p>${h.burn}</p><p>${h.burnTarget}</p>
    <h3 id="promotionTitle">${icon('crown')}${h.promotionTitle}</h3>${promotion}
    <h3>${h.kingTitle}</h3><p>${allowFlyingQueen ? h.king : variant.shortQueen}</p>
    <p>${queenCapture}</p><p>${h.kingChain}</p>
    <h3>${h.controlsTitle}</h3><p>${h.controls}</p><p>${h.keyboard}</p>
    <div class="actions"><button id="done" class="primary">${t.done}</button></div>`
}

const ruleNames = Object.keys(defaultRules) as (keyof GameRules)[]

function ruleControls() {
  const switches = ruleNames
    .map(
      (name) => `
    <button class="rule-switch" id="${name}" role="switch"
      aria-labelledby="${name}Title" aria-describedby="${name}Info">
      <strong id="${name}Title">${t.rules[name].title}</strong>
      <span class="rule-state" aria-hidden="true"><b></b><i></i></span>
      <span class="rule-info" id="${name}Info"></span>
    </button>`,
    )
    .join('')
  return `<section id="gameRules" aria-labelledby="rulesTitle">
    <h3 id="rulesTitle">${icon('book')}${t.rules.title}</h3>
    ${switches}
    <button id="restoreRules">${icon('restart')}${t.rules.restore}</button>
    <p id="ruleMessage" role="status"></p>
  </section>`
}

function bindRules(active: GameRules) {
  let saved = readRules()
  function render(changed: boolean) {
    for (const name of ruleNames) {
      const button = element(name)
      const enabled = saved[name]
      button.setAttribute('aria-checked', String(enabled))
      button.querySelector('b')!.textContent = enabled ? t.rules.yes : t.rules.no
      element(name + 'Info').textContent = enabled ? t.rules[name].on : t.rules[name].off
    }
    const pending = changed || ruleNames.some((name) => saved[name] !== active[name])
    element('ruleMessage').textContent = pending ? t.rules.pending : ''
  }
  function set(next: GameRules) {
    saved = next
    saveRules(saved)
    render(true)
    element('ruleMessage').scrollIntoView({ block: 'nearest' })
  }
  for (const name of ruleNames) {
    element(name).onclick = () => set({ ...saved, [name]: !saved[name] })
  }
  element('restoreRules').onclick = () => set(defaultRules)
  render(false)
}

function options(labels: Record<string, string>) {
  return Object.entries(labels)
    .map(([value, text]) => `<option value="${value}">${text}</option>`)
    .join('')
}

export class HUD {
  private modal = element<HTMLDialogElement>('panel')
  private revision = -1
  private quality: Quality = matchMedia('(pointer:coarse) and (max-width: 1023px)').matches
    ? 'balanced'
    : 'high'
  private game: Match
  private sound: Sound
  private view: Renderer
  private finished = false
  private navigation: Navigation

  constructor(game: Match, view: Renderer, sound: Sound, navigation: Navigation) {
    this.game = game
    this.view = view
    this.sound = sound
    this.navigation = navigation
    view.setQuality(this.quality)
    element('sound').onclick = () => {
      sound.set(!sound.enabled)
      this.syncAudio()
    }
    view.onRotationChange = () => this.syncCamera()
    element('rotate').onclick = () => {
      view.rotationEnabled = !view.rotationEnabled
      this.syncCamera()
    }
    element('reset').onclick = () => view.home()
    element('restart').onclick = () =>
      this.open(
        t.restartTitle,
        `<p>${t.restartBody}</p>
        <div class="actions"><button id="cancel">${t.cancel}</button>
        <button class="primary" id="confirm">${t.newGame}</button></div>`,
      )
    element('guide').onclick = () => this.open(t.guide, help(game.position.rules))
    element('settings').onclick = () => this.settings()
    element('home').onclick = () => {
      if (game.position.result) return navigation.menu()
      this.open(
        t.leave,
        `<p>${t.leaveBody}</p><div class="actions">
        <button id="cancel">${t.cancel}</button>
        <button id="leave" class="primary">${t.menu}</button></div>`,
      )
    }
    this.thinking(false)
    this.translate()
  }

  thinking(busy: boolean) {
    element('thinking').hidden = !busy
    element('who').hidden = busy
  }

  dispose() {
    this.modal.close()
    element('content').replaceChildren()
    for (const button of document.querySelectorAll<HTMLButtonElement>('nav button, footer button'))
      button.onclick = null
    element('arena').style.cursor = ''
  }

  private translate() {
    element('arena').setAttribute('aria-label', t.board)
    element('toolbar').setAttribute('aria-label', t.controls)
    element('sr').textContent = ''
    const config = this.navigation.config
    element('local').textContent = config ? t.versus + ' · ' + config.level : t.local
    element('homeText').textContent = t.menu
    element('thinkingText').textContent = t.thinking
    element('credit').innerHTML = credits()
    element('guideText').textContent = t.guide
    element('drag').textContent = t.drag
    element('scroll').textContent = t.scroll
    element('rotateText').textContent = t.rotate
    element('resetText').textContent = t.reset
    element('loadText').textContent = t.loading
    element('retry').textContent = t.reload
    label('guide', t.guide)
    label('settings', t.settings)
    label('restart', t.restart)
    label('home', t.menu)
    label('close', t.close)
    label('rotate', t.rotate)
    label('reset', t.reset, t.resetHint)
    this.syncAudio()
    for (const [i, side] of sides.entries()) {
      const card = element(side)
      const name = config ? (side === config.side ? t.computer : t.human) : t.player(i + 1)
      card.setAttribute('aria-label', `${t.team[side]}, ${name}`)
      card.innerHTML = `<div class="panel"><div class="portrait"></div>
        <div class="info"><small>${name}</small><h2>${t.team[side]}</h2>
        <div class="meter" aria-hidden="true">${'<b></b>'.repeat(12)}</div>
        <div class="stats"><div>${icon('helmet')}<span>${t.warriors}</span><strong></strong></div>
        <div>${icon('crown')}<span>${t.kings}</span><strong></strong></div></div></div></div>`
    }
    this.revision = -1
    this.update()
  }

  private syncCamera() {
    const locked = !!this.game.action
    const rotate = element<HTMLButtonElement>('rotate')
    rotate.disabled = locked
    rotate.setAttribute('aria-pressed', String(this.view.rotationEnabled))
    element<HTMLButtonElement>('reset').disabled = locked || !this.view.rotated
    const canDrag = this.view.rotationEnabled && !locked
    element('dragHint').hidden = !canDrag
    element('arena').classList.toggle('rotatable', canDrag)
  }

  private syncAudio() {
    const enabled = this.sound.enabled
    const button = element('sound')
    button.innerHTML = icon(enabled ? 'volume' : 'mute')
    button.setAttribute('aria-pressed', String(enabled))
    label('sound', t.sound, enabled ? t.mute : t.unmute)
  }

  private settings() {
    this.open(
      t.settings,
      `<div class="preferences"><div class="system-settings">
      <label>${t.language}<select id="language">${options(t.languages)}</select></label>
      <label>${t.speed}<select id="speed">${options(t.speeds)}</select></label>
      <label>${t.combatStyle}<select id="combatStyle">${options(t.styles)}</select></label>
      <label>${t.quality}<select id="quality">${options(t.qualities)}</select></label>
      <label>${t.combatCamera}<input type="checkbox" id="combatCamera"></label>
      <label>${t.sound}<input type="checkbox" id="effects"></label>
      <label>${t.musicVolume}<input type="range" min="0" max="100" id="musicVolume"></label>
      <p>${t.settingsHint}</p>
      </div>${ruleControls()}</div>
      <div class="actions"><button id="done" class="primary">${t.done}</button></div>`,
    )
    bindRules(this.game.position.rules)
    const locale = element<HTMLSelectElement>('language')
    locale.value = language
    locale.onchange = () => {
      setLanguage(locale.value)
      this.translate()
      this.settings()
      element('language').focus()
    }
    const speed = element<HTMLSelectElement>('speed')
    speed.value = this.game.speed
    speed.onchange = () => {
      this.game.speed = speed.value as Speed
    }
    const style = element<HTMLSelectElement>('combatStyle')
    style.value = this.view.director.combatStyle
    style.onchange = () =>
      this.view.director.setCombatStyle(style.value === 'hammers' ? 'hammers' : 'fists')
    const quality = element<HTMLSelectElement>('quality')
    quality.value = this.quality
    quality.onchange = () => {
      this.quality = quality.value as Quality
      this.view.setQuality(this.quality)
    }
    const effects = element<HTMLInputElement>('effects')
    const camera = element<HTMLInputElement>('combatCamera')
    camera.checked = this.view.combat.enabled
    camera.onchange = () => this.view.combat.setEnabled(camera.checked)
    effects.checked = this.sound.enabled
    const music = element<HTMLInputElement>('musicVolume')
    music.valueAsNumber = this.sound.musicVolume
    music.disabled = !effects.checked
    music.oninput = () => this.sound.setMusicVolume(music.valueAsNumber)
    effects.onchange = () => {
      this.sound.set(effects.checked)
      music.disabled = !effects.checked
      this.syncAudio()
    }
  }

  get paused() {
    return this.modal.open
  }

  private open(title: string, content: string) {
    element('title').textContent = title
    element('content').innerHTML = content
    if (!this.modal.open) this.modal.showModal()
    this.modal.scrollTop = 0
    for (const id of ['cancel', 'done'])
      if (element(id)) element(id).onclick = () => this.modal.close()
    if (element('leave')) element('leave').onclick = this.navigation.menu
    if (element('confirm'))
      element('confirm').onclick = () => {
        this.navigation.restart()
        this.view.home()
        this.view.cursor()
        this.modal.close()
        this.update()
      }
  }

  update() {
    const game = this.game
    if (this.revision === game.revision) return
    this.revision = game.revision
    const p = game.position
    const active = p.result && p.result.winner !== 'Draw' ? p.result.winner : p.side
    document.body.dataset.side = active
    element('counter').textContent = p.result ? t.gameOver : t.turn(p.turn)
    element('who').textContent = p.result
      ? t.winner[p.result.winner]
      : game.computerTurn
        ? t.computerTurn
        : t.who[active]
    element('arena').setAttribute('aria-disabled', String(game.locked || game.computerTurn))
    // Restart remains an explicit, confirmed interrupt for a pending action.
    this.syncCamera()
    for (const id of ['settings', 'guide', 'sound'])
      element<HTMLButtonElement>(id).disabled = !!game.action
    for (const s of sides) {
      const card = element(s)
      const army = game.displayBoard.filter((piece) => piece?.side === s)
      card.classList.toggle('active', active === s)
      const [warriors, kings] = card.querySelectorAll('strong')
      warriors.textContent = String(army.length)
      kings.textContent = String(army.filter((x) => x?.king).length)
      card.querySelectorAll('b').forEach((bar, i) => bar.classList.toggle('out', i >= army.length))
    }
    const message = element('message')
    let cue = 'cursor'
    let text = t.choose
    if (p.result) text = t.complete
    else if (game.promoting) {
      cue = 'crown'
      text = t.promoted(squareName(game.action!.to))
    } else if (game.action && game.action.burn !== null && game.phase !== 'MOVE_ANIMATION') {
      cue = 'flame'
      text = t.burning(squareName(game.action.burn))
    } else if (game.action)
      text =
        game.action.victim === null
          ? t.advance
          : this.view.director.combatStyle === 'fists'
            ? t.punch
            : t.strike
    else if (game.computerTurn) {
      cue = 'cpu'
      text = t.wait
    } else if (p.chain !== null) text = t.continueJump(squareName(p.chain))
    else if (p.threats.length) {
      cue = 'flame'
      text = t.warning
    } else if (game.selected !== null) text = t.destination
    else if (game.last?.burn != null) {
      cue = 'flame'
      text = t.burned(squareName(game.last.burn))
    } else if (game.last?.promote) {
      cue = 'crown'
      text = t.promoted(squareName(game.last.to))
    } else if (game.last?.victim != null) text = t.captured
    message.classList.toggle('hot', cue === 'flame')
    message.innerHTML = icon(cue) + text
    if (p.result && !this.finished) {
      this.open(
        t.winner[p.result.winner],
        `<p>${t.reason[p.result.reason]}</p>
        <div class="actions"><button id="leave">${t.menu}</button><button id="cancel">${t.viewBoard}</button>
        <button class="primary" id="confirm">${t.again}</button></div>`,
      )
    }
    this.finished = !!p.result
  }
}
