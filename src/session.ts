import { t } from './i18n/index.ts'
import { Computer, type ComputerConfig } from './ai/computer.ts'
import { Match } from './game/match.ts'
import { opening, turnStart } from './game/rules.ts'
import { readRules } from './rule-preferences.ts'
import { Renderer } from './view/renderer.ts'
import { loadWarrior } from './view/warrior-skin.ts'
import type { Sound } from './audio.ts'
import { controls } from './input.ts'
import { element, HUD } from './ui.ts'
import { scenario } from '../tests/scenarios.ts'

const canvas = element<HTMLCanvasElement>('arena')
const loading = element('loading')

export async function start(
  config: ComputerConfig | null,
  audio: Sound,
  menu: () => void,
  error: (message: string, reason?: unknown) => void,
) {
  await loadWarrior()
  const game = new Match(readRules())
  game.computer = config?.side ?? null
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) game.speed = 'reduced'
  const view = new Renderer(canvas, game, audio)
  if (import.meta.env.DEV || import.meta.env.MODE === 'validation') {
    const review = scenario(new URLSearchParams(location.search).get('scenario') ?? '')
    if (review) {
      game.reset(
        turnStart(
          review.board,
          review.side,
          review.turn,
          review.quietTurns,
          game.drawLimit,
          game.position.rules,
        ),
      )
    }
  }
  const ui = new HUD(game, view, audio, {
    config,
    restart: () => {
      computer?.cancel()
      game.reset(opening(readRules()))
    },
    menu: () => {
      dispose()
      menu()
    },
  })
  const computer = config ? new Computer(game, config.level, (busy) => ui.thinking(busy)) : null
  const events = new AbortController()
  const { signal } = events
  const resize = new ResizeObserver(() => view.resize())
  resize.observe(canvas)
  controls(canvas, game, view, audio, signal)
  let last = performance.now(),
    recovering = false,
    ready = false
  const timeout = setTimeout(() => {
    if (!ready) error(t.slow)
  }, 20000)
  let lostTimeout: ReturnType<typeof setTimeout>
  view.engine.onContextLostObservable.add(() => {
    recovering = true
    computer?.cancel()
    view.combat.restore()
    game.finish()
    error(t.restoring)
    lostTimeout = setTimeout(() => error(t.lost), 10000)
  })
  view.engine.onContextRestoredObservable.add(() => {
    clearTimeout(lostTimeout)
    view.resize()
    recovering = false
    element('match').inert = false
    loading.hidden = true
  })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        audio.pauseMusic()
        if (!ui.paused) game.finish()
      } else audio.unlock()
      last = performance.now()
    },
    { signal },
  )

  if (import.meta.env.MODE === 'validation') {
    void Promise.all([
      import('@babylonjs/core/Instrumentation/sceneInstrumentation'),
      import('./view/import.ts'),
    ]).then(([{ SceneInstrumentation }, { importModel }]) => {
      const stats = new SceneInstrumentation(view.scene)
      signal.addEventListener('abort', () => stats.dispose())
      if (!signal.aborted)
        Object.assign(window, { arenaTest: { game, view, ui, stats, importModel, audio, config } })
    })
  }
  view.engine.runRenderLoop(() => {
    if (recovering) return
    try {
      const now = performance.now()
      const ms = Math.min(now - last, 80)
      last = now
      if (ui.paused && ready) return
      if (ready) {
        // Keep the punch, reaction, sound and camera on the same capture clock.
        const punch = game.phase === 'CAPTURE_ANIMATION' && view.director.combatStyle === 'fists'
        game.tick(punch && game.speed !== 'reduced' ? ms * 1.15 : ms)
        if (!document.hidden) computer?.update()
      }
      ui.update()
      view.paint(game, ms)
      if (!ready && view.scene.isReady()) {
        ready = true
        clearTimeout(timeout)
        element('match').inert = false
        loading.hidden = true
      }
    } catch (e) {
      if (game.action) {
        // The planned result already exists. Recover a failed visual frame once,
        // even when the failure occurred halfway through the camera move.
        console.warn('Interrupted animation', e)
        view.combat.restore()
        game.finish()
        return
      }
      view.engine.stopRenderLoop()
      computer?.cancel()
      game.finish()
      error(t.stopped, e)
    }
  })
  function dispose() {
    computer?.cancel()
    clearTimeout(timeout)
    clearTimeout(lostTimeout)
    events.abort()
    resize.disconnect()
    view.engine.stopRenderLoop()
    ui.dispose()
    view.dispose()
    if (import.meta.env.MODE === 'validation') Reflect.deleteProperty(window, 'arenaTest')
  }
  window.addEventListener(
    'pagehide',
    (e) => {
      if (!e.persisted) dispose()
    },
    { signal },
  )
}
