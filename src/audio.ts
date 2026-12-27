import crownUrl from '../reference/crown-fx.mp3'
import musicUrl from '../reference/Cyberspell - Downward Spiral To Hell v12.mp3'
import fireUrl from '../reference/fire-fx.mp3'
import gruntUrl from '../reference/grunt-fx.mp3'
import hammerUrl from '../reference/hammer-fx.mp3'
import punchUrl from '../reference/punch-fx.mp3'
import type { Speed } from './game/match.ts'

type Cue = 'select' | 'step' | 'strike' | 'burn' | 'crown' | 'fall' | 'swing' | 'punch' | 'grunt'
const burnSeconds = { cinematic: 1.2, fast: 0.58, reduced: 0.24 }

function sample(url: string, offset: number, volume: number) {
  const data = fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null)
  return { data, offset, volume, buffer: null as AudioBuffer | null }
}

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
  private master?: GainNode
  private music = new Audio(musicUrl)
  private musicGain?: GainNode
  musicVolume = 30
  private fallbackPunch?: AudioBuffer
  // Skip the recordings' silent lead-ins and match their levels before the master gain.
  private samples = {
    strike: sample(hammerUrl, 0.2, 1),
    crown: sample(crownUrl, 0, 3),
    burn: sample(fireUrl, 0.58, 0.44),
    grunt: sample(gruntUrl, 0.05, 0.16),
    punch: sample(punchUrl, 0.38, 0.15),
  }

  unlock() {
    if (!this.enabled || !window.AudioContext) return
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      this.master = ctx.createGain()
      this.master.gain.value = 0.48
      this.master.connect(ctx.destination)
      // Stream the full song through the same output as the effects.
      this.music.loop = true
      this.musicGain = ctx.createGain()
      this.musicGain.gain.value = (this.musicVolume / 100) ** 2
      ctx.createMediaElementSource(this.music).connect(this.musicGain).connect(this.master)
      for (const clip of Object.values(this.samples)) {
        void clip.data
          .then((data) => data && ctx.decodeAudioData(data))
          .then((buffer) => {
            clip.buffer = buffer
          })
          .catch(() => {})
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    if (this.musicVolume && this.music.paused && !document.hidden) {
      // If playback is blocked, the next board interaction retries it.
      void this.music.play().catch(() => {})
    }
  }

  pauseMusic() {
    this.music.pause()
  }

  setMusicVolume(value: number) {
    this.musicVolume = value
    const gain = this.musicGain
    if (gain) gain.gain.setTargetAtTime((value / 100) ** 2, gain.context.currentTime, 0.015)
    if (value) this.unlock()
    else this.pauseMusic()
  }

  set(on: boolean) {
    this.enabled = on
    if (this.master) this.master.gain.value = on ? 0.48 : 0
    if (on) {
      this.unlock()
      this.cue('select')
    } else this.pauseMusic()
  }

  cue(which: Cue, speed: Speed = 'cinematic') {
    const c = this.ctx
    if (!c || !this.master || !this.enabled) return
    const t = c.currentTime
    const gain = c.createGain()
    gain.connect(this.master)
    if (
      which === 'burn' ||
      which === 'punch' ||
      which === 'strike' ||
      which === 'crown' ||
      which === 'grunt'
    ) {
      const clip = this.samples[which]
      if (clip.buffer || which === 'punch') {
        const source = c.createBufferSource()
        source.buffer = clip.buffer ?? (this.fallbackPunch ??= punchImpact(c))
        source.connect(gain)
        if (which === 'burn') {
          // Start closer to the burst at 0.85 s for shorter animations.
          const duration = burnSeconds[speed]
          const offset = Math.max(clip.offset, 0.85 - duration * 0.25)
          gain.gain.setValueAtTime(0, t)
          gain.gain.linearRampToValueAtTime(clip.volume, t + 0.012)
          gain.gain.setValueAtTime(clip.volume, t + duration * 0.6)
          gain.gain.linearRampToValueAtTime(0, t + duration)
          source.start(t, offset, duration)
        } else {
          gain.gain.value = clip.buffer ? clip.volume : 1
          source.start(0, clip.buffer ? clip.offset : 0)
        }
        return
      }
      if (which === 'grunt') return
    }
    const length = {
      select: 0.115,
      step: 0.16,
      strike: 0.35,
      burn: burnSeconds[speed],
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
    this.pauseMusic()
    void this.ctx?.close()
  }
}
