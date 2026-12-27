import type { Match } from '../game/match.ts'
import { plan, type Position, type Side } from '../game/rules.ts'
import type { Decision, Level, Request } from './search.ts'

export type ComputerConfig = Readonly<{ side: Side; level: Level }>
type Job = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>
const createWorker = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })

// A worker belongs to exactly one search. Position identity also invalidates
// a reply on reset to a visually identical board, even on the same turn.
export class Computer {
  private worker?: Job
  private expected?: Position
  private path: number[] = []
  private game: Match
  private level: Level
  private thinking: (busy: boolean) => void
  private create: () => Job
  private failed = false

  constructor(
    game: Match,
    level: Level,
    thinking: (busy: boolean) => void,
    create: () => Job = createWorker,
  ) {
    this.game = game
    this.level = level
    this.thinking = thinking
    this.create = create
  }

  private stop() {
    this.worker?.terminate()
    this.worker = undefined
    this.thinking(false)
  }

  cancel() {
    this.stop()
    this.expected = undefined
    this.path = []
    this.failed = false
  }

  // Called by the existing animation clock only when play is not paused.
  update() {
    const game = this.game
    if (game.action) return
    const position = game.position
    if (this.expected && this.expected !== position) this.cancel()
    if (!game.computerTurn || this.worker) return
    if (this.failed) throw Error('Computer move failed')
    if (this.path.length) {
      const [from, to] = this.path
      if (game.selected === null) game.choose(from, 'computer')
      if (game.selected !== from || !game.choose(to, 'computer'))
        throw Error('Invalid computer step')
      this.path.shift()
      this.expected = game.action!.next
      if (this.expected.chain === null) this.path = []
      return
    }
    const worker = (this.worker = this.create())
    const drawLimit = game.drawLimit
    this.expected = position
    worker.onmessage = ({ data }: MessageEvent<Decision>) => {
      if (this.worker !== worker) return
      this.stop()
      if (game.position !== position || game.drawLimit !== drawLimit || !game.computerTurn) return
      // Validate the entire returned path without trusting a worker board.
      // Only Match.choose may start playback and commit these steps.
      let p = position
      for (let i = 1; i < data.path.length; i++) {
        const action = plan(p, data.path[i - 1], data.path[i], drawLimit)
        if (!action || p.side !== position.side) {
          this.failed = true
          return
        }
        p = action.next
      }
      if (p === position || p.chain !== null) this.failed = true
      else this.path = data.path
    }
    worker.onerror = () => {
      if (this.worker !== worker) return
      this.stop()
      this.failed = true
    }
    this.thinking(true)
    worker.postMessage({ position, level: this.level, drawLimit } satisfies Request)
  }
}
