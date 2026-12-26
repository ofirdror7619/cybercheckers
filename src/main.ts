import { initializeLanguage, t } from './i18n/index.ts'
import { Match } from './game/match.ts'
import { Renderer } from './view/renderer.ts'
import { loadWarrior } from './view/warrior-skin.ts'
import { Sound } from './audio.ts'
import { controls } from './input.ts'
import { element, HUD } from './ui.ts'
import { scenario } from '../tests/scenarios.ts'

initializeLanguage()
element('loadText').textContent = t.loading
element('retry').textContent = t.reload
const canvas = element<HTMLCanvasElement>('arena')
const loading = element('loading')
element('retry').onclick = () => location.reload()
function error(message: string, reason?: unknown) {
  if (reason) console.error(reason)
  if (element<HTMLDialogElement>('panel').open) element<HTMLDialogElement>('panel').close()
  element('loadText').textContent = message
  loading.hidden = false
  element('retry').hidden = false
}

function start() {
  const game = new Match()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) game.speed = 'reduced'
  const audio = new Sound()
  const view = new Renderer(canvas, game, audio)
  if (import.meta.env.DEV || import.meta.env.MODE === 'validation') {
    const review = scenario(new URLSearchParams(location.search).get('scenario') ?? '')
    if (review) game.reset(review)
  }
  const ui = new HUD(game, view, audio)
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
    view.combat.restore()
    game.finish()
    error(t.restoring)
    lostTimeout = setTimeout(() => error(t.lost), 10000)
  })
  view.engine.onContextRestoredObservable.add(() => {
    clearTimeout(lostTimeout)
    view.resize()
    recovering = false
    loading.hidden = true
  })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden && !ui.paused) game.finish()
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
      Object.assign(window, { arenaTest: { game, view, ui, stats, importModel, audio } })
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
      }
      ui.update()
      view.paint(game, ms)
      if (!ready && view.scene.isReady()) {
        ready = true
        clearTimeout(timeout)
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
      game.finish()
      error(t.stopped, e)
    }
  })
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return
    clearTimeout(timeout)
    clearTimeout(lostTimeout)
    events.abort()
    resize.disconnect()
    view.engine.stopRenderLoop()
    audio.dispose()
    view.dispose()
  })
}
void loadWarrior()
  .then(start)
  .catch((e) => error(t.failed, e))
