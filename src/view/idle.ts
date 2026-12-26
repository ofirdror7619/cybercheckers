// Seconds on the director's render clock. All dimensions below are relative
// to the guard pose, in millimetres (1/1000 square) or radians.
const tau = 2 * Math.PI
const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo)
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const envelope = (t: number, up: number, down: number) => smooth(t / up) * smooth((1 - t) / (1 - down))

// Both teams sample the same clips. A clip can only write pose offsets.
export const gestures = [
  {
    name: 'scan',
    duration: 2.8,
    apply(p: IdleMotion, t: number, w: number) {
      const look = w * (1 - 1.85 * smooth((t - 0.36) / 0.31))
      p.yaw += 0.49 * look
      p.twist += 0.045 * look
      p.nod -= 0.045 * w
    },
  },
  {
    name: 'helmet',
    duration: 2.45,
    apply(p: IdleMotion, t: number, w: number) {
      p.reach = w
      p.scratch = Math.sin((t - 0.34) * tau * 6.4) * envelope(t, 0.44, 0.57) * w
      p.tilt -= 0.088 * w
      p.nod += 0.074 * w
      p.lift += 13 * w
    },
  },
  {
    name: 'neck',
    duration: 2.85,
    apply(p: IdleMotion, t: number, w: number) {
      p.tilt += 0.205 * w * Math.cos((t - 0.27) * tau)
      p.yaw -= 0.125 * w
      p.nod -= 0.147 * w * Math.sin(t * Math.PI)
      p.shoulder -= 9 * w
    },
  },
  {
    name: 'grip',
    duration: 1.9,
    apply(p: IdleMotion, t: number, w: number) {
      p.slide -= 53 * w
      p.lift += 23 * w * envelope(t, 0.52, 0.65)
      p.die += 0.098 * w
      p.nod += 0.14 * w
    },
  },
  {
    name: 'inspect',
    duration: 2.9,
    apply(p: IdleMotion, _t: number, w: number) {
      p.yaw -= 0.39 * w
      p.nod += 0.26 * w
      p.lift += 54 * w
      p.die += 0.16 * w
      p.slide -= 21 * w
    },
  },
  {
    name: 'shake',
    duration: 2.15,
    apply(p: IdleMotion, t: number, w: number) {
      p.release = w
      p.flick = Math.sin((t - 0.36) * tau * 4.6) * envelope(t, 0.42, 0.59) * w
      p.yaw += 0.085 * w
      p.lift += 14 * w
    },
  },
  {
    name: 'shoulders',
    duration: 2.35,
    apply(p: IdleMotion, t: number, w: number) {
      p.shoulder += 21 * w
      p.retract += 18 * w * Math.sin(t * tau)
      p.roll += 0.04 * w * Math.cos(t * tau)
      p.lift += 18 * w
    },
  },
  {
    name: 'settle',
    duration: 2.7,
    apply(p: IdleMotion, t: number, w: number) {
      p.shift -= 21 * w
      p.lower += 18 * w * envelope(t, 0.27, 0.36)
      p.roll -= 0.038 * w
      p.hips += 0.06 * w
      p.lift -= 12 * w
    },
  },
]

// Reserve a gesture once for its whole lifetime, including interruption.
// Never have two prominent copies of the same gesture on the board.
export class IdleClock {
  time = 0
  occupied = 0
  count = 0
  next = 0
  reset() {
    this.time = this.next = this.count = this.occupied = 0
  }
}

export class IdleMotion {
  private phase = between(0, tau)
  private drift = between(0, tau)
  private rate = tau / between(3.55, 4.65)
  private strength = between(0.83, 1.04)
  private due = 0
  private started = 0
  private previous = -1
  private canceled = -1
  private weight = 1
  private focus = 0
  private sampled = -1
  action = -1
  breath = 0
  shift = 0
  lower = 0
  hips = 0
  roll = 0
  twist = 0
  yaw = 0
  nod = 0
  tilt = 0
  shoulder = 0
  retract = 0
  lift = 0
  slide = 0
  die = 0
  reach = 0
  scratch = 0
  release = 0
  flick = 0

  reset() {
    this.action = this.canceled = this.sampled = -1
    this.focus = 0
    this.weight = 1
    this.due = between(1, 20)
  }

  update(
    clock: IdleClock,
    selected: boolean,
    busy: boolean,
    allow: boolean,
    reduced: boolean,
    force: boolean,
  ) {
    const now = clock.time
    // Sample resting rigs at most once per 60 Hz interval. Actions and
    // selection changes always receive a pose on their first render.
    if (
      !force &&
      !busy &&
      (reduced || Math.floor(now * 60 + this.phase) === Math.floor(this.sampled * 60 + this.phase))
    )
      return false
    const dt = Math.min(0.08, now - this.sampled)
    this.sampled = now
    const amount = dt / 0.22
    this.weight = reduced
      ? 0
      : busy
        ? Math.max(0, this.weight - amount)
        : Math.min(1, this.weight + amount)
    this.focus = reduced
      ? 0
      : selected && !busy
        ? Math.min(1, this.focus + amount)
        : Math.max(0, this.focus - amount)

    if (this.action >= 0 && (selected || busy || reduced) && this.canceled < 0) this.canceled = now
    if (
      this.action >= 0 &&
      (reduced ||
        now - this.started >= gestures[this.action].duration ||
        (this.canceled >= 0 && now - this.canceled >= 0.22))
    ) {
      clock.occupied &= ~(1 << this.action)
      clock.count--
      this.previous = this.action
      this.action = this.canceled = -1
      this.due = now + between(8, 25)
    }
    if (
      allow &&
      !reduced &&
      !busy &&
      !selected &&
      this.action < 0 &&
      now >= this.due &&
      clock.count < 3 &&
      now >= clock.next
    ) {
      let choice = Math.floor(Math.random() * gestures.length)
      while (choice === this.previous || clock.occupied & (1 << choice))
        choice = (choice + 1) % gestures.length
      this.action = choice
      this.started = now
      clock.count++
      clock.occupied |= 1 << choice
      clock.next = now + between(0.4, 0.8)
    }

    const a = now * this.rate + this.phase
    const b = now * this.rate * 0.54 + this.drift
    const focus = smooth(this.focus)
    const gain = smooth(this.weight) * this.strength
    const breath = (this.breath = gain * Math.sin(a))
    const sway = gain * Math.sin(b)
    this.shift = 10 * sway
    this.hips = 0.025 * sway
    this.lower = 2.5 * sway - 3 * breath
    this.roll = 0.013 * sway
    this.twist = 0.018 * gain * Math.cos(b)
    this.yaw = 0.073 * gain * Math.sin(b * 1.53 + this.phase)
    this.nod = 0.029 * gain * Math.sin(a * 0.74 + this.drift) + 0.035 * focus
    this.tilt = -0.014 * sway
    this.shoulder = 5 * breath
    this.retract = 3 * gain * Math.cos(a)
    this.lift = 6 * gain * Math.sin(a - 0.48) + 12 * focus
    this.slide = -6 * focus
    this.die = 0.018 * sway
    this.reach = this.scratch = this.release = this.flick = 0
    if (this.action >= 0) {
      const clip = gestures[this.action]
      // Retrace the hand path from wherever the player interrupted it.
      const t = ((this.canceled < 0 ? now : this.canceled) - this.started) / clip.duration
      const blend = this.canceled < 0 ? 1 : 1 - smooth((now - this.canceled) / 0.22)
      clip.apply(this, t, envelope(t, 0.34, 0.66) * blend)
    }
    return true
  }
}
