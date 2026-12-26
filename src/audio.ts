function punchImpact(c: AudioContext) {
  // Short glove slap over a deeper, rapidly damped body hit.
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * 0.21), c.sampleRate)
  const samples = buffer.getChannelData(0)
  let phase = 0
  let noise = 0
  for (let i = 0; i < samples.length; i++) {
    const seconds = i / c.sampleRate
    phase += (2 * Math.PI * (62 + 145 * Math.exp(-seconds * 54))) / c.sampleRate
    noise += 0.4 * (2 * Math.random() - 1 - noise)
    samples[i] = 0.72 * Math.sin(phase) * Math.exp(-seconds * 28) + 0.9 * noise * Math.exp(-seconds * 78)
  }
  return buffer
}

export class Sound {
  enabled = true
  private ctx?: AudioContext
  private impact?: AudioBuffer
  private punch?: AudioBuffer
  private master?: GainNode
  private loading = fetch('/impact.mp3')
    .then((r) => r.arrayBuffer())
    .catch(() => null)

  unlock() {
    if (!this.enabled || !window.AudioContext) return
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      this.punch = punchImpact(ctx)
      this.master = ctx.createGain()
      this.master.gain.value = 0.48
      this.master.connect(ctx.destination)
      void this.loading
        .then((data) => data && ctx.decodeAudioData(data))
        .then((b) => {
          if (b) this.impact = b
        })
        .catch(() => {})
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
  }

  set(on: boolean) {
    this.enabled = on
    if (this.master) this.master.gain.value = on ? 0.48 : 0
    this.unlock()
    if (on) this.cue('select')
  }

  cue(which: 'select' | 'step' | 'strike' | 'burn' | 'crown' | 'fall' | 'swing' | 'punch') {
    const c = this.ctx
    if (!c || !this.master || !this.enabled) return
    const t = c.currentTime
    if (which === 'punch' || (which === 'strike' && this.impact)) {
      const hit = c.createBufferSource()
      hit.buffer = which === 'punch' ? this.punch! : this.impact!
      hit.connect(this.master)
      hit.start()
      return
    }
    const gain = c.createGain()
    gain.connect(this.master)
    const length = {
      select: 0.115,
      step: 0.16,
      strike: 0.35,
      burn: 1.2,
      crown: 0.45,
      fall: 0.35,
      swing: 0.22,
    }[which]
    const freq = { select: 890, step: 122, strike: 160, burn: 405, crown: 440, fall: 94, swing: 65 }[
      which
    ]
    gain.gain.setValueAtTime(0.001, t)
    gain.gain.linearRampToValueAtTime(
      which === 'select' ? 0.105 : which === 'swing' ? 0.125 : 0.21,
      t + (which === 'swing' ? 0.15 : 0.008),
    )
    gain.gain.exponentialRampToValueAtTime(0.001, t + length)
    if (which === 'burn' || which === 'step' || which === 'fall' || which === 'swing') {
      const noise = c.createBuffer(1, Math.round(c.sampleRate * length), c.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const source = c.createBufferSource()
      source.buffer = noise
      const filter = c.createBiquadFilter()
      filter.frequency.setValueAtTime(220, t)
      filter.frequency.linearRampToValueAtTime(
        which === 'burn' ? 3800 : which === 'swing' ? 2300 : 1120,
        t + length * (which === 'swing' ? 0.77 : 0.24),
      )
      filter.frequency.exponentialRampToValueAtTime(100, t + length)
      source.connect(filter).connect(gain)
      source.start()
    }
    if (which === 'swing') return
    if (which === 'fall') {
      // Damped plate resonance over the landing thud.
      for (const hz of [373, 814, 1297]) {
        const plate = c.createOscillator()
        const ring = c.createGain()
        ring.gain.value = 0.14
        plate.frequency.value = hz
        plate.connect(ring).connect(gain)
        plate.start(t + 0.03)
        plate.stop(t + length)
      }
    }
    const wave = c.createOscillator()
    wave.type = which === 'select' ? 'sine' : 'triangle'
    wave.frequency.setValueAtTime(freq, t)
    wave.frequency.exponentialRampToValueAtTime(
      which === 'crown' ? 1250 : which === 'select' ? 550 : 34,
      t + length * 0.8,
    )
    wave.connect(gain)
    wave.start()
    wave.stop(t + length)
  }
  dispose() {
    void this.ctx?.close()
  }
}
