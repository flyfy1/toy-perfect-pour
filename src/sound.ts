// Perfect Pour's sound (pour.md section 4), synthesised. One continuous bed (landing noise through two
// bandpasses that crossfade with the wall share, then a resonant "filling" bandpass, plus a fizz), and
// one-shots: glug blips, drops on stop, the cap pop, gulps, two glasses touching.
import { audio } from './engine/AudioEngine'

type Bed = { plunge: BiquadFilterNode; wall: BiquadFilterNode; pg: GainNode; wg: GainNode; fill: BiquadFilterNode; fizz: GainNode; out: GainNode }
let bed: Bed | null = null
let glugAt = 0
const muted = () => document.hidden

function makeBed(): Bed | null {
  const ctx = audio.ctx
  if (!ctx) return null
  const len = ctx.sampleRate * 2
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const out = ctx.createGain()
  out.gain.value = 0.9
  out.connect(ctx.destination)
  const fill = ctx.createBiquadFilter()
  fill.type = 'peaking'
  fill.frequency.value = 380
  fill.Q.value = 6
  fill.gain.value = 14
  fill.connect(out)
  const plunge = ctx.createBiquadFilter()
  plunge.type = 'bandpass'
  plunge.frequency.value = 1800
  plunge.Q.value = 0.9
  const wall = ctx.createBiquadFilter()
  wall.type = 'bandpass'
  wall.frequency.value = 3200
  wall.Q.value = 1.2
  const pg = ctx.createGain()
  const wg = ctx.createGain()
  pg.gain.value = wg.gain.value = 0
  src.connect(plunge).connect(pg).connect(fill)
  src.connect(wall).connect(wg).connect(fill)
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 5200
  const fizz = ctx.createGain()
  fizz.gain.value = 0
  src.connect(hp).connect(fizz).connect(out)
  src.start()
  return { plunge, wall, pg, wg, fill, fizz, out }
}

export const sound = {
  unlock() {
    audio.unlock()
    if (!bed) bed = makeBed()
  },
  /** every frame: flow 0..1, wall share 0..1, fall 0..1, fill 0..106, foam volume, bottle left 0..1 */
  frame(flow: number, w: number, hn: number, fill: number, VF: number, bottle: number, now: number) {
    if (!bed || !audio.ctx) return false
    const t = audio.ctx.currentTime
    const k = muted() ? 0 : 1
    bed.plunge.frequency.setTargetAtTime(1400 + 1200 * hn, t, 0.05)
    bed.pg.gain.setTargetAtTime(k * 0.14 * flow * (1 - w), t, 0.03)
    bed.wg.gain.setTargetAtTime(k * 0.05 * flow * w, t, 0.03)
    bed.fill.frequency.setTargetAtTime(380 + 7.2 * Math.min(100, fill), t, 0.05)
    bed.fizz.gain.setTargetAtTime(k * Math.min(0.03, VF * 0.0006), t, 0.2)
    // glug: 4 to 7 a second, faster and higher as the bottle empties
    if (flow > 0.3 && now >= glugAt && k) {
      const e = 1 - bottle
      glugAt = now + 1000 / (4 + 3 * e) * (0.85 + Math.random() * 0.3)
      const f = 170 + 160 * e
      audio.tone({ freq: f, freqEnd: f * 1.3, type: 'sine', dur: 0.07, gain: 0.16, attack: 0.004 })
      return true
    }
    return false
  },
  lipSlap() {
    audio.noise({ dur: 0.06, gain: 0.07, filter: 'bandpass', freq: 900, q: 2 })
  },
  drops() {
    for (let i = 0; i < 4 + Math.floor(Math.random() * 2); i++)
      audio.tone({ freq: 900 + Math.random() * 700, freqEnd: 1500 + Math.random() * 600, type: 'sine', dur: 0.05, gain: 0.07, delay: 0.08 + i * (0.09 + Math.random() * 0.08) })
  },
  pop() {
    audio.noise({ dur: 0.05, gain: 0.35, filter: 'bandpass', freq: 1800, q: 1.4 })
    audio.tone({ freq: 520, freqEnd: 300, type: 'triangle', dur: 0.06, gain: 0.18 })
    audio.noise({ dur: 0.45, gain: 0.08, filter: 'highpass', freq: 4000, attack: 0.02, delay: 0.04 })
  },
  capRattle() {
    for (let i = 0; i < 5; i++) audio.tone({ freq: 2400 + Math.random() * 1500, type: 'square', dur: 0.02, gain: 0.025, delay: i * 0.05 })
  },
  gulp(i: number) {
    audio.tone({ freq: 140 - i * 10, freqEnd: 90, type: 'sine', dur: 0.16, gain: 0.3, attack: 0.01 })
    audio.noise({ dur: 0.12, gain: 0.05, filter: 'lowpass', freq: 600, delay: 0.03 })
  },
  clink() {
    audio.tone({ freq: 2090, type: 'sine', dur: 0.5, gain: 0.12 })
    audio.tone({ freq: 3140, type: 'sine', dur: 0.45, gain: 0.07, delay: 0.004 })
  },
  thud() {
    audio.tone({ freq: 160, freqEnd: 90, type: 'sine', dur: 0.12, gain: 0.22 })
  },
}
