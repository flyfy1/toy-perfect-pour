// The loop and the finger: hold to pour, slide sideways to tilt the glass (pour.md section 1).
import { fill, STEP } from './model'
import { bake, draw, ratioOf, type Art } from './scene/draw'
import { newWorld, resize, tick, type World } from './scene/world'
import { t } from './i18n'

export type Script = { T: number; step: (W: World) => boolean | void; readout?: boolean }
export type Hooks = { onFirst?: () => void }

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
    return () => {}
  }

  let x0 = 0
  let id = -1
  let first = true
  const down = (e: PointerEvent) => {
    if (id !== -1) return
    id = e.pointerId
    x0 = e.clientX
    W.on = true
    W.aim = 0
    cv.setPointerCapture?.(e.pointerId)
    if (first) (first = false), hooks.onFirst?.()
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    W.aim = 40 * Math.min(1, Math.abs(e.clientX - x0) / (0.36 * innerWidth))
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    id = -1
    W.on = false
  }
  cv.addEventListener('pointerdown', down)
  cv.addEventListener('pointermove', move)
  cv.addEventListener('pointerup', up)
  cv.addEventListener('pointercancel', up)
  addEventListener('resize', size)

  let last = performance.now()
  let acc = 0
  let raf = 0
  const loop = (now: number) => {
    acc = Math.min(0.1, acc + (now - last) / 1000)
    last = now
    while (acc >= STEP) {
      tick(W)
      acc -= STEP
    }
    const want = !W.on && W.g.flow === 0 && fill(W.g) > 0.5 ? 1 : W.on ? 0.35 : readA
    readA += (want - readA) * 0.15
    frame()
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)
  return () => {
    cancelAnimationFrame(raf)
    cv.removeEventListener('pointerdown', down)
    cv.removeEventListener('pointermove', move)
    cv.removeEventListener('pointerup', up)
    cv.removeEventListener('pointercancel', up)
    removeEventListener('resize', size)
  }
}
