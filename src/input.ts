import { squareName, t } from './i18n/index.ts'
import type { Match } from './game/match.ts'
import type { Renderer } from './view/renderer.ts'
import type { Sound } from './audio.ts'
import { element } from './ui.ts'

export function controls(
  canvas: HTMLCanvasElement,
  game: Match,
  view: Renderer,
  audio: Sound,
  signal: AbortSignal,
) {
  let cursor = 42
  function choose(i: number) {
    if (i === -1) game.cancel()
    else if (game.choose(i)) {
      cursor = i
      if (!game.locked) audio.cue('select')
    }
  }
  const pointers = new Map<number, { x: number; y: number }>()
  let dragging = false,
    startX = 0,
    startY = 0
  let valid = false
  // The board handles swipes and pinches via pointer events. Cancel the browser's
  // fling gesture so a tap on a camera button immediately after a swipe still clicks.
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false, signal })
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (game.action || !element('loading').hidden) return
      audio.unlock()
      canvas.focus({ preventScroll: true })
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      dragging = pointers.size > 1
      valid = !game.locked && !game.computerTurn
      startX = e.clientX
      startY = e.clientY
      canvas.setPointerCapture(e.pointerId)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (game.action) return
      const pos = pointers.get(e.pointerId)
      const x = e.clientX,
        y = e.clientY
      if (!pos) {
        if (game.computerTurn) {
          canvas.style.cursor = ''
          return
        }
        const i = view.pick(x, y, game)
        const allowed = game.choices.some((m) => m.to === i) || game.canPlay(i)
        canvas.style.cursor = allowed ? 'pointer' : ''
        view.cursor(allowed ? i : -1)
        return
      }
      if (Math.hypot(x - startX, y - startY) > 6) dragging = true
      if (pointers.size === 2) {
        const other = [...pointers.values()].find((v) => v !== pos)!
        const dist = (px: number, py: number) => Math.max(5, Math.hypot(px - other.x, py - other.y))
        view.scale(dist(pos.x, pos.y) / dist(x, y))
      } else if (dragging) {
        view.orbit(x - pos.x, y - pos.y)
        view.cursor()
      }
      if (dragging) {
        pos.x = x
        pos.y = y
      }
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!pointers.delete(e.pointerId) || dragging || !valid || game.locked || game.computerTurn) return
      view.cursor()
      choose(view.pick(e.clientX, e.clientY, game))
    },
    { signal },
  )
  canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId), { signal })
  canvas.addEventListener(
    'pointerleave',
    () => {
      if (!game.action) view.cursor()
    },
    { signal },
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (game.action) return
      view.scale(Math.exp(Math.sign(e.deltaY) * 0.073))
    },
    { passive: false, signal },
  )

  window.addEventListener(
    'keydown',
    (e) => {
      if (element<HTMLDialogElement>('panel').open || e.altKey || e.ctrlKey || e.metaKey) return
      if (game.action || !element('loading').hidden) return
      if (e.code === 'KeyR' || e.key.toLowerCase() === 'r') {
        if (view.rotated) view.home()
        return
      }
      if (game.computerTurn) return
      if (e.key === 'Escape') {
        game.cancel()
        view.cursor()
        return
      }
      if (game.locked || (e.target !== canvas && e.target !== document.body)) return
      const r = Math.floor(cursor / 8),
        c = cursor % 8
      switch (e.key) {
        case 'ArrowUp':
          if (r) cursor -= 8
          break
        case 'ArrowDown':
          if (r < 7) cursor += 8
          break
        case 'ArrowLeft':
          if (c) cursor--
          break
        case 'ArrowRight':
          if (c < 7) cursor++
          break
        case 'Enter':
        case ' ':
          if (!e.repeat) {
            audio.unlock()
            choose(cursor)
          }
          break
        default:
          return
      }
      e.preventDefault()
      canvas.focus({ preventScroll: true })
      view.cursor(cursor, true)
      const p = game.position.board[cursor]
      const choices = game.choices
      element('sr').textContent = [
        squareName(cursor),
        p ? (p.king ? t.king : t.man)[p.side] : t.empty,
        game.canPlay(cursor) ? t.available : '',
        choices.length ? t.destinations(choices.map((m) => squareName(m.to)).join(', ')) : '',
      ]
        .filter(Boolean)
        .join('. ')
    },
    { signal },
  )
}
