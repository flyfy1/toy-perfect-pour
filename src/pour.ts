// The loop and the finger: hold to pour, slide sideways to tilt the glass (pour.md section 1).
import { BOTTLE, fill, foamPct, onLine, POUR_VERDICTS, STEP, verdict, type Verdict } from './model'
import { bake, draw, ratioOf, type Art } from './scene/draw'
import { newGlassIn, newWorld, popCap, resize, tick, type World } from './scene/world'
import { RIM, toWorld } from './scene/geo'
import { t, tx } from './i18n'
import { act, track } from './analytics'
import { live, offer, peakEvery, sharePeak, stats } from './share'
import { haptic } from './engine/juice'
import { sound } from './sound'

export type Script = { T: number; step: (W: World) => boolean | void; readout?: boolean }
export type Hooks = {
  onFirst?: () => void
  onPill?: (p: 'cheers' | 'drink' | null) => void
  onLines?: (lines: string[]) => void
  onCount?: (n: number, k: number) => void
}
export type PourApi = { drink: () => void; cheers: () => void; dispose: () => void }

/** The card's picture (the card cover-fits it into a wide window): the readout on the left, the glass
 *  from just above the rim to near the base on the right, cut from the frozen frame. */
export function snapshot(cv: HTMLCanvasElement, W: World, dpr: number, ratio: string, label: string) {
  const { U, cx, yT } = W.L
  const rim = yT - 16 * U
  const cw = 32 * U
  const ch = 15 * U
  const c = document.createElement('canvas')
  c.width = Math.round(cw * dpr)
  c.height = Math.round(ch * dpr)
  const x = c.getContext('2d')!
  x.scale(dpr, dpr)
  const bg = x.createLinearGradient(0, 0, 0, ch)
  bg.addColorStop(0, '#1C1510')
  bg.addColorStop(1, '#2A1D14')
  x.fillStyle = bg
  x.fillRect(0, 0, cw, ch)
  const sx = Math.max(0, cx - 5 * U)
  const sw = Math.min(W.L.w - sx, 20 * U)
  const sy = rim - 1.5 * U
  x.drawImage(cv, sx * dpr, sy * dpr, sw * dpr, ch * dpr, cw - 20 * U, 0, sw, ch)
  // a soft seam between the painted left and the frame
  const seam = x.createLinearGradient(cw - 20 * U, 0, cw - 18 * U, 0)
  seam.addColorStop(0, 'rgba(36,26,18,1)')
  seam.addColorStop(1, 'rgba(36,26,18,0)')
  x.fillStyle = seam
  x.fillRect(cw - 20 * U, 0, 2 * U, ch)
  x.textAlign = 'center'
  x.fillStyle = 'rgba(255,248,231,0.65)'
  x.font = `500 ${1.1 * U}px ui-sans-serif, system-ui, -apple-system, "PingFang SC", sans-serif`
  x.fillText(label, 7 * U, 5.6 * U)
  x.fillStyle = '#FFF3D6'
  x.shadowColor = 'rgba(255,170,60,0.5)'
  x.shadowBlur = U
  x.font = `700 ${3.4 * U}px ui-sans-serif, system-ui, -apple-system, sans-serif`
  x.fillText(ratio, 7 * U, 9.4 * U)
  return c
}

export function startPour(cv: HTMLCanvasElement, hooks: Hooks = {}, opts: { seed?: number; dpr?: number; script?: Script; onFrozen?: (snap: () => HTMLCanvasElement) => void } = {}) {
  const ctx = cv.getContext('2d')!
  const dpr = opts.dpr ?? Math.min(2, window.devicePixelRatio || 1)
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9)
  const W = newWorld(innerWidth, innerHeight, seed)
  let art: Art | undefined
  let readA = 0
  const size = () => {
    cv.width = Math.round(innerWidth * dpr)
    cv.height = Math.round(innerHeight * dpr)
    cv.style.width = innerWidth + 'px'
    cv.style.height = innerHeight + 'px'
    resize(W, innerWidth, innerHeight)
    art = bake(W, dpr, t('pour_label'), art)
  }
  size()
  const frame = () => {
    const ratio = ratioOf(W)
    draw(ctx, W, art!, dpr, { readout: ratio ? { ratio, label: t('pour_ratio'), alpha: readA } : undefined })
  }

  if (opts.script) {
    // a scripted still: run the whole sim at the fixed step, then draw once and freeze
    const s = opts.script
    for (let i = 0; i < Math.round(s.T / STEP); i++) {
      if (s.step(W)) break
      tick(W)
    }
    readA = s.readout ? 1 : 0
    frame()
    const w = window as unknown as { __ready?: boolean; __pour?: unknown }
    w.__pour = { VL: W.g.VL, VF: W.g.VF, fill: fill(W.g), lip: W.g.lip, over: W.g.over, th: W.th, ratio: ratioOf(W) }
    if (opts.onFrozen) opts.onFrozen(() => snapshot(cv, W, dpr, ratioOf(W), t('pour_ratio')))
    else w.__ready = true
    return { drink() {}, cheers() {}, dispose() {} }
  }

  // ---- the game: verdicts, the 干杯 / 干了 pill, drinking, the bottle and its cap
  W.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const G = {
    n: 0, // glasses with a verdict
    k: 0, // golden glasses
    idx: 1, // this glass's number
    judged: false, // this glass has had a verdict
    goldenHere: false,
    tops: 0,
    spilled: false,
    lastV: '' as Verdict | '',
    sessionGolden: false,
    bottles: 1,
    secs: 0,
  }
  type Phase = 'pour' | 'judged' | 'drink' | 'swap'
  let phase: Phase = 'pour'
  let releasedAt = -1
  let anim: { kind: 'drink' | 'swap'; t0: number; from: number; wait: number } | null = null
  let pill: 'cheers' | 'drink' | null = null
  let startAt = -1 // a new bottle opens first (220 ms), then it pours
  let lipHap = 0
  const setPill = (p: typeof pill) => {
    if (p !== pill) (pill = p), hooks.onPill?.(p)
  }

  const judge = () => {
    const g = W.g
    const v = verdict(g)
    const foam = foamPct(g)
    const firstHere = !G.judged
    G.judged = true
    if (firstHere) {
      G.n++
      act('pour')
    }
    const lines: string[] = []
    if (v !== 'fine') lines.push(tx(`pour_${v}`))
    const line = v === 'golden' && onLine(g)
    if (v === 'golden') {
      if (!G.goldenHere) (G.goldenHere = true), G.k++
      if (!G.sessionGolden && tx('pour_proverb')) lines.push(tx('pour_proverb'))
      if (line) lines.push(t('pour_on_line'))
      sound.clink()
      haptic([10, 50, 10])
    } else if (v === 'overflow') haptic(24)
    G.lastV = v
    stats.n = G.n
    stats.k = G.k
    stats.last = v
    track('pour_result', { n: G.idx, verdict: v, foam, fill: Math.round(fill(g)), secs: Math.round(g.secs * 10) / 10, tops: G.tops, on_line: line ? 1 : 0, tilt: Math.round(g.maxTilt / 5) * 5 })
    hooks.onCount?.(G.n, G.k)
    hooks.onLines?.(lines)
    phase = 'judged'
    readA = 1
    frame()
    const data = { n: G.idx, k: G.k, b: 100 - foam, f: foam, v: POUR_VERDICTS.indexOf(v) + 1, t: G.tops, line: line ? 1 : 0 }
    const peak = { snap: snapshot(cv, W, dpr, ratioOf(W), t('pour_ratio')), data }
    if (v === 'golden' && !G.sessionGolden) {
      G.sessionGolden = true
      sharePeak('pour', peak)
    } else if (firstHere) peakEvery('pour', G.n, peak)
    live.data = () => data
  }

  const startDrink = () => {
    if (phase !== 'judged') return
    phase = 'drink'
    setPill(null)
    act('drink')
    track('bottoms_up', { n: G.idx })
    anim = { kind: 'drink', t0: W.t, from: fill(W.g), wait: 0 }
  }

  const capHit = (x: number, y: number) => W.cap.landed && Math.hypot(x - W.cap.x, y - W.cap.y) < 28
  let x0 = 0
  let id = -1
  let first = true
  const down = (e: PointerEvent) => {
    if (id !== -1) return
    sound.unlock()
    if (first) (first = false), hooks.onFirst?.()
    if (capHit(e.clientX, e.clientY)) {
      // the cap: each tap spins and rattles it; the second is the way to scratch
      W.cap.vr = 16 + Math.random() * 6
      sound.capRattle()
      haptic(6)
      offer('pour', 'cap', () => (W.cap.on ? [W.cap.x, W.cap.y] : null))
      return
    }
    if (phase === 'drink' || phase === 'swap') return
    id = e.pointerId
    x0 = e.clientX
    W.aim = 0
    cv.setPointerCapture?.(e.pointerId)
    haptic(8)
    if (phase === 'judged') phase = 'pour'
    G.tops++
    if (G.tops > 1) act('topup')
    setPill(null)
    if (W.g.bottle <= 0.5) {
      // the bottle is empty: open the next one
      W.g.bottle = BOTTLE
      G.bottles++
      popCap(W)
      sound.pop()
      track('new_bottle', { n: G.bottles })
      startAt = W.t + 0.22
    } else W.on = true
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    W.aim = 40 * Math.min(1, Math.abs(e.clientX - x0) / (0.36 * innerWidth))
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    id = -1
    W.on = false
    startAt = -1
    releasedAt = W.t
    if (W.g.flow > 0.2) sound.drops()
  }
  cv.addEventListener('pointerdown', down)
  cv.addEventListener('pointermove', move)
  cv.addEventListener('pointerup', up)
  cv.addEventListener('pointercancel', up)
  addEventListener('resize', size)
  const hide = () => track('session_pours', { n: G.n, golden: G.k, secs: Math.round(G.secs) })
  addEventListener('pagehide', hide)

  const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2)
  const back = (x: number) => 1 + 2.5 * (x - 1) ** 3 + 1.5 * (x - 1) ** 2
  const game = () => {
    const g = W.g
    if (startAt > 0 && W.t >= startAt && id !== -1) (startAt = -1), (W.on = true)
    if (W.on) G.secs += STEP
    if (W.on && g.bottle <= 0) W.on = false
    // the first spill in a glass
    if (!G.spilled && g.lip + g.over > 0.05) {
      G.spilled = true
      track('spill', { n: G.idx, where: g.lip > g.over ? 'lip' : 'over' })
    }
    if (g.spilt > 0 && W.th >= 8 && W.t >= lipHap) {
      lipHap = W.t + 0.12
      haptic(10)
      sound.lipSlap()
    }
    if (phase === 'pour' && !W.on && g.flow === 0 && releasedAt >= 0) {
      if (W.t - releasedAt >= 0.9 && (fill(g) >= 92 || g.lip + g.over > 0.05)) {
        releasedAt = -1
        judge()
      } else if (fill(g) >= 30) setPill('cheers')
    }
    if (phase === 'judged') setPill('drink')
    if (anim?.kind === 'drink') {
      // lift, three gulps (380 ms each, 90 ms apart, each leaves a ring), set down
      const e = W.t - anim.t0
      W.lift = 1.5 * W.base.U * Math.min(1, e / 0.25, Math.max(0, (1.75 - e) / 0.25))
      const gi = Math.floor((e - 0.25) / 0.47)
      const ge = (e - 0.25) % 0.47
      if (e >= 0.25 && gi < 3) {
        const target = anim.from * (1 - (gi + Math.min(1, ease(ge / 0.38))) / 3)
        const f = fill(g)
        if (f > 0.01) {
          const k = Math.max(0, target) / f
          g.VL *= k
          g.VF *= k
        }
        if (W.rings.length <= gi && ge >= 0.38) {
          W.rings.push(W.foamC + 0.2)
          sound.gulp(gi)
        }
      }
      if (e >= 2) {
        W.lift = 0
        g.VL = g.VF = 0
        sound.thud()
        // a golden glass, drunk and set down: by tradition, the glass is next
        const wait = G.lastV === 'golden' ? 3.2 : 0.5
        if (G.lastV === 'golden') {
          const at = () => {
            const p = toWorld(W.L, 0, 0, RIM)
            return [p.x, p.y] as const
          }
          offer('pour', 'glass', at)
        }
        phase = 'swap'
        anim = { kind: 'swap', t0: W.t, from: 0, wait }
      }
    } else if (anim?.kind === 'swap') {
      const e = W.t - anim.t0 - anim.wait
      const out = W.base.cx + 6 * W.base.U
      const inn = W.base.w - W.base.cx + 6 * W.base.U
      if (e < 0) W.ox = 0
      else if (e < 0.3) W.ox = -out * (e / 0.3) ** 2
      else if (e < 0.66) {
        if (anim.from === 0) {
          anim.from = 1
          newGlassIn(W)
          G.idx++
          G.judged = G.goldenHere = G.spilled = false
          G.tops = 0
          G.lastV = ''
          readA = 0
          hooks.onLines?.(G.idx === 6 ? [t('pour_sixth')] : [])
        }
        const x = (e - 0.3) / 0.36
        W.ox = inn * (1 - (W.reduced ? ease(x) : back(x)))
      } else {
        W.ox = 0
        anim = null
        phase = 'pour'
        sound.thud()
      }
    }
  }

  let last = performance.now()
  let acc = 0
  let raf = 0
  const loop = (now: number) => {
    acc = Math.min(0.1, acc + (now - last) / 1000)
    last = now
    while (acc >= STEP) {
      tick(W)
      game()
      acc -= STEP
    }
    const g = W.g
    const hn = Math.min(1, (2 + 15 * (1 - Math.min(1, fill(g) / 100))) / 17)
    if (sound.frame(g.flow, g.w, hn, fill(g), g.VF, g.bottle / BOTTLE, now)) haptic(6)
    const want = phase === 'drink' || phase === 'swap' ? 0 : phase === 'judged' ? 1 : fill(g) < 0.5 ? 0 : W.on ? 0.35 : 0.6
    readA += (want - readA) * 0.15
    frame()
    raf = requestAnimationFrame(loop)
  }
  live.snap = () => snapshot(cv, W, dpr, ratioOf(W), t('pour_ratio'))
  raf = requestAnimationFrame(loop)
  return {
    drink: startDrink,
    cheers: () => {
      if (phase === 'pour' && !W.on && fill(W.g) >= 30) (releasedAt = -1), judge()
    },
    dispose: () => {
      cancelAnimationFrame(raf)
      cv.removeEventListener('pointerdown', down)
      cv.removeEventListener('pointermove', move)
      cv.removeEventListener('pointerup', up)
      cv.removeEventListener('pointercancel', up)
      removeEventListener('resize', size)
      removeEventListener('pagehide', hide)
    },
  }
}
