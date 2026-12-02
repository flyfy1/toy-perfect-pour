// Things drawn once: the night-market backdrop and table, the foam tile, the bottle.
import type { Lay } from './geo'

export type Rng = () => number
export function rngFrom(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  return c
}

export type Bulb = { x: number; y: number; r: number; col: string; a: number }

/** Backdrop: night sky, string lights and stall shapes out of focus, the table. Device pixels. */
export function bakeBackdrop(L: Lay, dpr: number, seed: number) {
  const r = rngFrom(seed * 31 + 5)
  const c = canvas(L.w * dpr, L.h * dpr)
  const x = c.getContext('2d')!
  x.scale(dpr, dpr)
  const { w, h, U, yT } = L
  const sky = x.createLinearGradient(0, 0, 0, yT)
  sky.addColorStop(0, '#14110E')
  sky.addColorStop(1, '#2A1D14')
  x.fillStyle = sky
  x.fillRect(0, 0, w, yT + 1)
  // stall awnings, very dim
  x.fillStyle = 'rgba(255,190,120,0.05)'
  x.beginPath()
  x.moveTo(-10, 0.2 * h)
  x.quadraticCurveTo(0.35 * w, 0.17 * h, 0.62 * w, 0.24 * h)
  x.lineTo(0.62 * w, 0.27 * h)
  x.quadraticCurveTo(0.3 * w, 0.22 * h, -10, 0.25 * h)
  x.fill()
  x.fillStyle = 'rgba(200,60,40,0.06)'
  x.beginPath()
  x.moveTo(0.55 * w, 0.31 * h)
  x.quadraticCurveTo(0.8 * w, 0.27 * h, w + 10, 0.3 * h)
  x.lineTo(w + 10, 0.35 * h)
  x.quadraticCurveTo(0.8 * w, 0.32 * h, 0.55 * w, 0.355 * h)
  x.fill()
  // a far stall: a warm lit window block, out of focus
  const win = x.createRadialGradient(0.82 * w, 0.52 * h, 0, 0.82 * w, 0.52 * h, 0.3 * w)
  win.addColorStop(0, 'rgba(255,170,80,0.10)')
  win.addColorStop(1, 'rgba(255,170,80,0)')
  x.fillStyle = win
  x.fillRect(0, 0, w, yT)
  const glow = x.createRadialGradient(0.15 * w, 0.62 * h, 0, 0.15 * w, 0.62 * h, 0.4 * w)
  glow.addColorStop(0, 'rgba(255,110,60,0.07)')
  glow.addColorStop(1, 'rgba(255,110,60,0)')
  x.fillStyle = glow
  x.fillRect(0, 0, w, yT)

  // bulbs: six on a sagging string, ten loose ones
  const cols = ['#FFB347', '#FF6B4A', '#FFE08A']
  const bulbs: Bulb[] = []
  const y0 = 0.05 * h
  const sag = (t: number) => y0 + Math.sin(t * Math.PI) * 0.05 * h + t * 0.02 * h
  x.strokeStyle = 'rgba(255,200,150,0.06)'
  x.lineWidth = 2
  x.beginPath()
  for (let i = 0; i <= 20; i++) {
    const t = i / 20
    const px = -0.05 * w + t * 1.1 * w
    if (i) x.lineTo(px, sag(t))
    else x.moveTo(px, sag(t))
  }
  x.stroke()
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5 + (r() - 0.5) * 0.3) / 6
    bulbs.push({ x: -0.05 * w + t * 1.1 * w, y: sag(t) + 0.4 * U, r: (1.2 + r() * 1.0) * U, col: cols[i % 3], a: (0.28 + r() * 0.14) * 0.6 })
  }
  // loose lights, higher up and smaller, and none behind the readout above the glass
  const clear = { x: L.cx, y: yT - 20 * U }
  for (let i = 0, tries = 0; i < 10 && tries < 200; tries++) {
    const b = { x: r() * w, y: (0.08 + r() * 0.3) * h, r: (0.9 + r() * 1.7) * U, col: cols[Math.floor(r() * 3)], a: (0.16 + r() * 0.2) * 0.6 }
    if (Math.abs(b.x - clear.x) < 6.5 * U + b.r && Math.abs(b.y - clear.y) < 4.5 * U + b.r) continue
    bulbs.push(b)
    i++
  }
  bulbs[9].col = '#7FD6C2'
  bulbs[9].a = 0.16
  x.globalCompositeOperation = 'lighter'
  for (const b of bulbs) bokeh(x, b)
  x.globalCompositeOperation = 'source-over'

  // table: worn wood seen at a shallow angle
  const tb = x.createLinearGradient(0, yT, 0, h)
  tb.addColorStop(0, '#3A2618')
  tb.addColorStop(1, '#22160E')
  x.fillStyle = tb
  x.fillRect(0, yT, w, h - yT)
  x.lineCap = 'round'
  for (let i = 0; i < 14; i++) {
    const yy = yT + 4 + Math.pow(r(), 1.4) * (h - yT)
    x.strokeStyle = `rgba(${r() < 0.5 ? '20,10,4' : '120,80,48'},0.12)`
    x.lineWidth = 0.6 + r() * 1.2
    x.beginPath()
    const x0 = -20 + r() * w * 0.3
    x.moveTo(x0, yy)
    x.bezierCurveTo(x0 + w * 0.3, yy + (r() - 0.5) * 6, x0 + w * 0.6, yy + (r() - 0.5) * 6, x0 + w * (0.7 + r() * 0.6), yy + (r() - 0.5) * 4)
    x.stroke()
  }
  const sh = x.createLinearGradient(0, yT, 0, yT + 3 * U)
  sh.addColorStop(0, 'rgba(255,214,150,0.09)')
  sh.addColorStop(1, 'rgba(255,214,150,0)')
  x.fillStyle = sh
  x.fillRect(0, yT, w, 3 * U)
  // the bulbs smeared on the lacquer
  x.globalCompositeOperation = 'lighter'
  for (const b of bulbs.slice(0, 6)) {
    const gx = x.createRadialGradient(b.x, yT + 1.4 * U, 0, b.x, yT + 1.4 * U, b.r * 1.6)
    gx.addColorStop(0, hexA(b.col, 0.07))
    gx.addColorStop(1, hexA(b.col, 0))
    x.fillStyle = gx
    x.save()
    x.translate(b.x, yT + 1.4 * U)
    x.scale(1, 0.25)
    x.translate(-b.x, -(yT + 1.4 * U))
    x.fillRect(b.x - b.r * 2, yT + 1.4 * U - b.r * 2, b.r * 4, b.r * 4)
    x.restore()
  }
  x.globalCompositeOperation = 'source-over'
  // the table's back edge catches light
  x.fillStyle = 'rgba(255,214,150,0.16)'
  x.fillRect(0, yT - 0.5, w, 1)
  // a few nicks in the wood
  for (let i = 0; i < 9; i++) {
    x.fillStyle = 'rgba(15,8,3,0.25)'
    x.beginPath()
    x.ellipse(r() * w, yT + 0.1 * (h - yT) + r() * 0.85 * (h - yT), 1 + r() * 3, 0.5 + r(), 0, 0, Math.PI * 2)
    x.fill()
  }
  // a plate of edamame at the edge of the table
  const px = -0.04 * w
  const py = yT + 0.66 * (h - yT)
  x.save()
  x.translate(px, py)
  x.scale(0.82, 0.82)
  x.fillStyle = 'rgba(0,0,0,0.35)'
  x.beginPath()
  x.ellipse(0.4 * U, 0.5 * U, 5.4 * U, 1.7 * U, 0, 0, Math.PI * 2)
  x.fill()
  x.fillStyle = '#E9E4D8'
  x.beginPath()
  x.ellipse(0, 0, 5.2 * U, 1.6 * U, 0, 0, Math.PI * 2)
  x.fill()
  x.strokeStyle = '#2F5E8C'
  x.lineWidth = 0.22 * U
  x.beginPath()
  x.ellipse(0, 0, 4.95 * U, 1.45 * U, 0, 0, Math.PI * 2)
  x.stroke()
  x.fillStyle = '#CFC8B8'
  x.beginPath()
  x.ellipse(0, 0.12 * U, 3.6 * U, 0.95 * U, 0, 0, Math.PI * 2)
  x.fill()
  for (let i = 0; i < 26; i++) {
    const ex = (r() - 0.5) * (4.6 - i * 0.08) * U
    const ey = (r() - 0.55) * (1.1 - i * 0.02) * U - i * 0.018 * U
    const ang = (r() - 0.5) * 2.4
    const len = 0.62 + r() * 0.2
    x.save()
    x.translate(ex, ey)
    x.rotate(ang)
    const empty = i % 7 === 3
    const pg = x.createLinearGradient(0, -0.3 * U, 0, 0.3 * U)
    pg.addColorStop(0, empty ? '#C9C48A' : '#A6CC6E')
    pg.addColorStop(0.5, empty ? '#A9A468' : '#7FA650')
    pg.addColorStop(1, empty ? '#7D7A4C' : '#4E7530')
    x.fillStyle = pg
    x.beginPath()
    x.moveTo(-len * U, 0)
    x.bezierCurveTo(-len * U, -0.36 * U, -0.25 * U, -0.22 * U, 0, -0.3 * U)
    x.bezierCurveTo(0.25 * U, -0.38 * U, len * U, -0.3 * U, (len + 0.12) * U, -0.02 * U)
    x.bezierCurveTo(len * U, 0.3 * U, 0.25 * U, 0.26 * U, 0, 0.24 * U)
    x.bezierCurveTo(-0.25 * U, 0.3 * U, -len * U, 0.34 * U, -len * U, 0)
    x.fill()
    x.strokeStyle = 'rgba(30,50,10,0.35)'
    x.lineWidth = 0.04 * U
    x.stroke()
    x.fillStyle = 'rgba(255,255,230,0.3)'
    x.beginPath()
    x.ellipse(-0.15 * U, -0.14 * U, 0.4 * U, 0.06 * U, 0, 0, Math.PI * 2)
    x.fill()
    x.restore()
  }
  // coarse salt catching the light
  for (let i = 0; i < 40; i++) {
    const sx = (r() - 0.45) * 5 * U
    const sy = (r() - 0.6) * 1.3 * U
    x.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`
    x.fillRect(sx, sy, 0.09 * U, 0.09 * U)
    if (i % 8 === 0) {
      x.fillStyle = 'rgba(255,255,255,0.5)'
      x.fillRect(sx - 0.18 * U, sy + 0.03 * U, 0.45 * U, 0.03 * U)
      x.fillRect(sx + 0.03 * U, sy - 0.18 * U, 0.03 * U, 0.45 * U)
    }
  }
  x.restore()
  return { img: c, bulbs }
}

export function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export function bokeh(x: CanvasRenderingContext2D, b: Bulb, k = 1) {
  const g = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r)
  g.addColorStop(0, hexA(b.col, b.a * 0.75 * k))
  g.addColorStop(0.82, hexA(b.col, b.a * 0.9 * k))
  g.addColorStop(0.93, hexA(b.col, b.a * 1.25 * k))
  g.addColorStop(1, hexA(b.col, 0))
  x.fillStyle = g
  x.beginPath()
  x.arc(b.x, b.y, b.r, 0, Math.PI * 2)
  x.fill()
}

/** Packed foam bubbles, seamless tile, `px` device pixels square. */
export function bakeFoam(px: number, seed: number) {
  const r = rngFrom(seed * 7 + 11)
  const c = canvas(px, px)
  const x = c.getContext('2d')!
  const k = px / 256
  for (let i = 0; i < 520; i++) {
    const cx = r() * px
    const cy = r() * px
    const rad = (2 + Math.pow(r(), 2) * 5.5) * k
    for (let ox = -px; ox <= px; ox += px)
      for (let oy = -px; oy <= px; oy += px) {
        const X = cx + ox
        const Y = cy + oy
        if (X < -rad || X > px + rad || Y < -rad || Y > px + rad) continue
        x.fillStyle = 'rgba(255,255,255,0.16)'
        x.beginPath()
        x.arc(X, Y, rad, 0, Math.PI * 2)
        x.fill()
        x.strokeStyle = 'rgba(176,138,74,0.22)'
        x.lineWidth = 0.7 * k
        x.beginPath()
        x.arc(X, Y, rad, 0.15 * Math.PI, 1.05 * Math.PI)
        x.stroke()
        x.fillStyle = 'rgba(255,255,255,0.85)'
        x.beginPath()
        x.arc(X - rad * 0.4, Y - rad * 0.45, Math.max(0.6 * k, rad * 0.18), 0, Math.PI * 2)
        x.fill()
      }
  }
  return c
}

/** The bottle, mouth at the left end, axis along +x, `U` css px, drawn at `dpr`. Returns the canvas and its offsets (U). */
export function bakeBottle(U: number, dpr: number, label: string) {
  const len = 19.5
  const pad = 0.4
  const R = 1.65
  const c = canvas((len + pad * 2) * U * dpr, (R * 2 + pad * 2) * U * dpr)
  const x = c.getContext('2d')!
  x.scale(dpr * U, dpr * U)
  x.translate(pad, pad + R)
  // outline: lip, neck, shoulder, body (U)
  const out = new Path2D()
  out.moveTo(0, -0.74)
  out.lineTo(0.55, -0.74)
  out.lineTo(0.62, -0.6)
  out.lineTo(6.2, -0.64)
  out.bezierCurveTo(7.8, -0.7, 8.2, -R, 9.8, -R)
  out.lineTo(len - 0.5, -R)
  out.quadraticCurveTo(len, -R, len, -R + 0.5)
  out.lineTo(len, R - 0.5)
  out.quadraticCurveTo(len, R, len - 0.5, R)
  out.lineTo(9.8, R)
  out.bezierCurveTo(8.2, R, 7.8, 0.7, 6.2, 0.64)
  out.lineTo(0.62, 0.6)
  out.lineTo(0.55, 0.74)
  out.lineTo(0, 0.74)
  out.closePath()
  const g = x.createLinearGradient(0, -R, 0, R)
  g.addColorStop(0, '#2E7A4E')
  g.addColorStop(0.18, '#3F8C5C')
  g.addColorStop(0.3, '#1F5E3A')
  g.addColorStop(0.8, '#174A2D')
  g.addColorStop(1, '#0F3320')
  x.fillStyle = g
  x.fill(out)
  // the beer inside darkens the body
  x.save()
  x.clip(out)
  x.fillStyle = 'rgba(40,24,4,0.35)'
  x.fillRect(7.5, -R, len, R * 2)
  // highlight streaks
  x.fillStyle = 'rgba(255,255,255,0.32)'
  x.fillRect(1.2, -0.44, 4.8, 0.14)
  x.fillRect(9.6, -1.2, len - 10.4, 0.26)
  x.fillStyle = 'rgba(255,255,255,0.12)'
  x.fillRect(9.6, -0.8, len - 10.4, 0.14)
  x.fillStyle = 'rgba(0,0,0,0.25)'
  x.fillRect(0, R - 0.4, len, 0.4)
  x.restore()
  // lip ring
  x.fillStyle = '#2B744A'
  x.fillRect(0, -0.74, 0.55, 1.48)
  x.fillStyle = 'rgba(255,255,255,0.4)'
  x.fillRect(0.05, -0.62, 0.42, 0.16)
  // neck band
  x.fillStyle = '#EDE0C2'
  x.fillRect(3.4, -0.64, 1.6, 1.28)
  x.fillStyle = '#C8281E'
  x.fillRect(3.4, -0.64, 0.16, 1.28)
  x.fillRect(4.84, -0.64, 0.16, 1.28)
  // body label
  const lx = 11.2
  const lw = 6.6
  const lab = x.createLinearGradient(0, -R, 0, R)
  lab.addColorStop(0, '#FBF3DE')
  lab.addColorStop(0.55, '#F4EAD2')
  lab.addColorStop(1, '#CDBF9E')
  x.fillStyle = lab
  x.fillRect(lx, -R, lw, R * 2)
  x.strokeStyle = '#C8281E'
  x.lineWidth = 0.09
  x.strokeRect(lx + 0.25, -R + 0.25, lw - 0.5, R * 2 - 0.5)
  // fish outline
  x.save()
  x.translate(lx + 1.45, -0.15)
  x.scale(0.82, 0.82)
  fish(x)
  x.strokeStyle = '#C8281E'
  x.lineWidth = 0.13
  x.stroke()
  x.restore()
  x.fillStyle = '#3A2618'
  x.textBaseline = 'middle'
  x.font = '700 0.95px ui-sans-serif, system-ui, -apple-system, sans-serif'
  x.fillText('0.0% vol', lx + 2.7, -0.55)
  x.font = '600 0.68px ui-sans-serif, system-ui, -apple-system, "PingFang SC", sans-serif'
  x.fillStyle = '#C8281E'
  x.fillText(label, lx + 2.7, 0.55, lw - 3)
  x.fillStyle = 'rgba(0,0,0,0.18)'
  x.fillRect(lx, R - 0.5, lw, 0.5)
  return { img: c, pad, R, len }
}

/** A small fish, about 2 U long, nose at +x. */
export function fish(x: CanvasRenderingContext2D) {
  x.beginPath()
  x.moveTo(1.1, 0)
  x.bezierCurveTo(0.7, -0.62, -0.3, -0.62, -0.62, 0)
  x.bezierCurveTo(-0.3, 0.62, 0.7, 0.62, 1.1, 0)
  x.moveTo(-0.62, 0)
  x.lineTo(-1.05, -0.42)
  x.lineTo(-1.05, 0.42)
  x.closePath()
  x.moveTo(0.62, -0.1)
  x.arc(0.58, -0.1, 0.05, 0, Math.PI * 2)
}
