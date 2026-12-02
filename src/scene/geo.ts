// Layout and glass geometry. Glass-local units are U with y up: origin at the middle of the base's
// underside, outer 8.2 U x 16 U, cavity x in [-3.7, 3.7], y in [1, 16] (W 7.4 U, H 15 U, the model's numbers).
// The glass tips clockwise on the lower right edge of its base.
import { H, W } from '../model'

export const OUT = 4.1 // outer half-width
export const IN = W / 2 // cavity half-width
export const FLOOR = 1 // cavity floor (solid base above the table)
export const RIM = FLOOR + H // 16
export const D = Math.PI / 180

export type Lay = { w: number; h: number; U: number; yT: number; cx: number; px: number; py: number }

export function layout(w: number, h: number): Lay {
  const GH = Math.min(0.3 * h, 0.62 * w)
  const U = GH / 16
  const yT = Math.round(0.78 * h)
  const cx = w <= h ? 0.3 * w : Math.max(0.3 * w, w / 2 - 6 * U)
  return { w, h, U, yT, cx, px: cx + OUT * U, py: yT }
}

export type P = { x: number; y: number }

/** glass-local (U, y up) -> screen, for a glass tilted by `th` radians */
export function toWorld(L: Lay, th: number, x: number, y: number): P {
  const dx = (x - OUT) * L.U
  const dy = -y * L.U
  const c = Math.cos(th)
  const s = Math.sin(th)
  return { x: L.px + dx * c - dy * s, y: L.py + dx * s + dy * c }
}
export function toLocal(L: Lay, th: number, X: number, Y: number): P {
  const dx = X - L.px
  const dy = Y - L.py
  const c = Math.cos(th)
  const s = Math.sin(th)
  // inverse rotation
  const rx = dx * c + dy * s
  const ry = -dx * s + dy * c
  return { x: rx / L.U + OUT, y: -ry / L.U }
}
/** Put the context into glass-local pixels: (x U, -y U) after this. */
export function glassFrame(ctx: CanvasRenderingContext2D, L: Lay, th: number) {
  ctx.translate(L.px, L.py)
  ctx.rotate(th)
  ctx.translate(-OUT * L.U, 0)
}

/** Height above the level reference for a local point, with the surface tilted `a` radians against the glass. */
export const height = (a: number, x: number, y: number) => -x * Math.sin(a) + y * Math.cos(a)
/** The level line in local coordinates: point at level coordinate s and height c. */
export const onLevel = (a: number, s: number, c: number): P => ({ x: s * Math.cos(a) - c * Math.sin(a), y: s * Math.sin(a) + c * Math.cos(a) })
/** level coordinate of a local point */
export const levelS = (a: number, x: number, y: number) => x * Math.cos(a) + y * Math.sin(a)

const CAV: P[] = [
  { x: -IN, y: FLOOR },
  { x: IN, y: FLOOR },
  { x: IN, y: RIM },
  { x: -IN, y: RIM },
]

/** Cavity clipped to height <= c (Sutherland-Hodgman against one half-plane). */
export function below(a: number, c: number, poly: P[] = CAV): P[] {
  const out: P[] = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const hp = height(a, p.x, p.y) - c
    const hq = height(a, q.x, q.y) - c
    if (hp <= 0) out.push(p)
    if (hp < 0 !== hq < 0) {
      const t = hp / (hp - hq)
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
    }
  }
  return out
}
export function area(poly: P[]) {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    s += p.x * q.y - q.x * p.y
  }
  return Math.abs(s) / 2
}
/** The height c of a level surface (tilted `a` against the glass) holding `v` of 100. */
export function level(a: number, v: number) {
  const target = (Math.max(0, Math.min(100, v)) / 100) * W * H
  let lo = Infinity
  let hi = -Infinity
  for (const p of CAV) {
    const h = height(a, p.x, p.y)
    lo = Math.min(lo, h)
    hi = Math.max(hi, h)
  }
  if (target <= 0) return lo
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2
    if (area(below(a, m)) < target) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}
