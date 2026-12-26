export class Sound {
  enabled = true
  private ctx?: AudioContext
  private impact?: AudioBuffer
  private master?: GainNode
  private loading = fetch('/impact.mp3')
    .then((r) => r.arrayBuffer())
    .catch(() => null)

  unlock() {
    if (!this.enabled || !window.AudioContext) return
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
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

  cue(which: 'select' | 'step' | 'strike' | 'burn' | 'crown') {
    const c = this.ctx
    if (!c || !this.master || !this.enabled) return
    const t = c.currentTime
    if (which === 'strike' && this.impact) {
      const hit = c.createBufferSource()
      hit.buffer = this.impact
      hit.connect(this.master)
      hit.start()
      return
    }
    const gain = c.createGain()
    gain.connect(this.master)
    const length = { select: 0.115, step: 0.16, strike: 0.35, burn: 1.2, crown: 0.45 }[which]
    const freq = { select: 890, step: 122, strike: 160, burn: 405, crown: 440 }[which]
    gain.gain.setValueAtTime(0.001, t)
    gain.gain.linearRampToValueAtTime(which === 'select' ? 0.105 : 0.21, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.001, t + length)
    if (which === 'burn' || which === 'step') {
      const noise = c.createBuffer(1, Math.round(c.sampleRate * length), c.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const source = c.createBufferSource()
      source.buffer = noise
      const filter = c.createBiquadFilter()
      filter.frequency.setValueAtTime(220, t)
      filter.frequency.linearRampToValueAtTime(which === 'burn' ? 3800 : 1120, t + length * 0.24)
      filter.frequency.exponentialRampToValueAtTime(100, t + length)
      source.connect(filter).connect(gain)
      source.start()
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
