// One frame, back to front: backdrop, table light and shadow, puddle, glass back, beer, bubbles, foam,
// wall film, stream, crown, glass front, condensation, outside blobs, spill, bottle, readout.
import { fill, foamPct } from '../model'
import { bakeBackdrop, bakeBottle, bakeFoam, bokeh, fish, type Bulb } from './bake'
import { below, D, FLOOR, glassFrame, height, IN, levelS, onLevel, OUT, RIM, toWorld, type P } from './geo'
import { topAt, type Node, type World } from './world'

export type Art = {
  key: string
  bg: HTMLCanvasElement
  bulbs: Bulb[]
  foam: HTMLCanvasElement
  bottle: ReturnType<typeof bakeBottle>
  pattern: CanvasPattern | null
}

export function bake(W: World, dpr: number, label: string, old?: Art): Art {
  const key = `${W.L.w}x${W.L.h}@${dpr}`
  if (old && old.key === key) return old
  const b = bakeBackdrop(W.L, dpr, W.seed)
  return { key, bg: b.img, bulbs: b.bulbs, foam: old?.foam ?? bakeFoam(256, W.seed), bottle: bakeBottle(W.L.U, dpr, label), pattern: null }
}

export type Overlay = { readout?: { ratio: string; label: string; alpha: number } }

export function draw(ctx: CanvasRenderingContext2D, W: World, art: Art, dpr: number, o: Overlay = {}) {
  const { L } = W
  const U = L.U
  const th = W.th * D
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(art.bg, 0, 0)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  // table: the amber light the beer throws, the glass's shadow, the puddle
  const g = W.g
  const base = toWorld(L, th, 0, 0)
  const lifted = Math.min(1, W.lift / (2 * U))
  ctx.save()
  ctx.globalAlpha = 1 - 0.6 * lifted
  ctx.translate(base.x, L.yT + 0.9 * U)
  ctx.scale(1, 0.16)
  const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, 6 * U)
  sh.addColorStop(0, 'rgba(0,0,0,0.55)')
  sh.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = sh
  ctx.fillRect(-7 * U, -7 * U, 14 * U, 14 * U)
  ctx.restore()
  if (W.th > 1 && !W.lift) {
    // contact: the low base edge sits on the table
    const k = Math.min(1, W.th / 10)
    const cx = L.px - 0.3 * U * Math.sin(th)
    const cg = ctx.createRadialGradient(cx, L.yT + 0.15 * U, 0, cx, L.yT + 0.15 * U, 1.6 * U)
    cg.addColorStop(0, `rgba(0,0,0,${0.7 * k})`)
    cg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.save()
    ctx.translate(cx, L.yT + 0.15 * U)
    ctx.scale(1.6, 0.35)
    ctx.translate(-cx, -(L.yT + 0.15 * U))
    ctx.fillStyle = cg
    ctx.fillRect(cx - 2 * U, L.yT - 2 * U, 4 * U, 4 * U)
    ctx.restore()
  }
  if (g.VL > 1) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.translate(base.x - 1.2 * U, L.yT + 2.2 * U)
    ctx.scale(1, 0.2)
    const am = ctx.createRadialGradient(0, 0, 0, 0, 0, 7 * U)
    const k = Math.min(1, g.VL / 70)
    am.addColorStop(0, `rgba(255,170,40,${0.3 * k})`)
    am.addColorStop(0.5, `rgba(230,130,20,${0.12 * k})`)
    am.addColorStop(1, 'rgba(230,130,20,0)')
    ctx.fillStyle = am
    ctx.fillRect(-8 * U, -8 * U, 16 * U, 16 * U)
    ctx.restore()
  }
  if (W.puddle.r > 0) {
    const p = W.puddle
    ctx.save()
    ctx.translate(p.x, L.yT + 1.3 * U)
    ctx.scale(1, 0.22)
    const pr = p.r * U
    const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, pr)
    pg.addColorStop(0, 'rgba(214,138,20,0.55)')
    pg.addColorStop(0.85, 'rgba(196,118,14,0.5)')
    pg.addColorStop(1, 'rgba(255,214,140,0.65)')
    ctx.fillStyle = pg
    ctx.beginPath()
    ctx.ellipse(0, 0, pr, pr * 0.9, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // ---- glass, local frame
  ctx.save()
  glassFrame(ctx, L, th)
  const X = (p: P) => p.x * U
  const Y = (p: P) => -p.y * U
  const poly = (pts: P[]) => {
    ctx.beginPath()
    pts.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))))
    ctx.closePath()
  }
  // back of the cavity and the back half of the rim
  ctx.fillStyle = 'rgba(255,255,255,0.035)'
  ctx.fillRect(-IN * U, -RIM * U, 2 * IN * U, (RIM - FLOOR) * U)
  // the lights behind, seen through the glass: flipped and squeezed, as a thick tumbler does
  ctx.save()
  ctx.beginPath()
  ctx.rect(-OUT * U, -RIM * U, 2 * OUT * U, RIM * U)
  ctx.clip()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const lens = toWorld(L, th, 0, (FLOOR + RIM) / 2)
  ctx.globalAlpha = 0.42
  ctx.translate(lens.x, lens.y)
  ctx.scale(-0.5, 0.92)
  ctx.translate(-lens.x, -lens.y)
  ctx.drawImage(art.bg, 0, 0, art.bg.width, art.bg.height, 0, 0, L.w, L.h)
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(0, -RIM * U, IN * U, 0.36 * U, 0, Math.PI, 2 * Math.PI)
  ctx.stroke()

  // beer
  const a = W.a
  const beer = below(a, W.beerC)
  const hasBeer = g.VL > 0.05 && beer.length > 2
  if (hasBeer) {
    ctx.save()
    poly(beer)
    ctx.clip()
    const hg = ctx.createLinearGradient(-IN * U, 0, IN * U, 0)
    hg.addColorStop(0, '#B8700C')
    hg.addColorStop(0.12, '#C97F0E')
    hg.addColorStop(0.4, '#F5B92E')
    hg.addColorStop(0.55, '#FFD257')
    hg.addColorStop(0.88, '#D8900F')
    hg.addColorStop(1, '#A9650A')
    ctx.fillStyle = hg
    ctx.fillRect(-OUT * U, -RIM * U - 20 * U, 2 * OUT * U, (RIM + 20) * U)
    // depth: darker toward the base
    const top = onLevel(a, 0, W.beerC)
    const vg = ctx.createLinearGradient(0, Y(top), 0, -FLOOR * U)
    vg.addColorStop(0, 'rgba(90,40,0,0)')
    vg.addColorStop(1, 'rgba(90,40,0,0.22)')
    ctx.fillStyle = vg
    ctx.fillRect(-OUT * U, -RIM * U - 20 * U, 2 * OUT * U, (RIM + 20) * U)
    // the lights behind glow through, flipped by the glass
    ctx.save()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = 'lighter'
    const mid = toWorld(L, th, 0, (FLOOR + RIM) / 2)
    for (const b of art.bulbs) {
      const fx = mid.x - (b.x - mid.x) * 0.22
      const fy = mid.y + (b.y - L.h * 0.3) * 0.12
      bokeh(ctx, { ...b, x: fx, y: fy, r: b.r * 1.3, col: b.col === '#7FD6C2' ? '#FFE08A' : b.col }, 0.08)
    }
    const core = ctx.createRadialGradient(mid.x - 0.4 * U, mid.y + 1 * U, 0, mid.x, mid.y, 7 * U)
    core.addColorStop(0, 'rgba(255,226,140,0.12)')
    core.addColorStop(1, 'rgba(255,236,160,0)')
    ctx.fillStyle = core
    ctx.fillRect(mid.x - 9 * U, mid.y - 9 * U, 18 * U, 18 * U)
    ctx.restore()
    // the plunge's pale turbulence
    if (W.churn > 0.02 && W.land.kind === 1) {
      const p0 = onLevel(a, W.land.s, W.beerC)
      const depth = 2.5 + 2.5 * W.churn
      const cg = ctx.createLinearGradient(0, Y(p0), 0, Y(p0) + depth * U)
      cg.addColorStop(0, `rgba(255,240,200,${0.4 * W.churn})`)
      cg.addColorStop(1, 'rgba(255,240,200,0)')
      ctx.fillStyle = cg
      ctx.beginPath()
      ctx.moveTo(X(p0) - 1.1 * U, Y(p0))
      ctx.lineTo(X(p0) + 1.1 * U, Y(p0))
      ctx.lineTo(X(p0) + 0.35 * U, Y(p0) + depth * U)
      ctx.lineTo(X(p0) - 0.35 * U, Y(p0) + depth * U)
      ctx.fill()
    }
    // bubbles
    ctx.lineWidth = Math.max(0.6, 0.035 * U)
    for (const b of W.bubs) {
      const r = b.r * U
      const x = b.x * U
      const y = -b.y * U
      ctx.strokeStyle = b.cloud ? 'rgba(255,246,220,0.7)' : 'rgba(255,244,210,0.8)'
      ctx.fillStyle = b.cloud ? 'rgba(255,240,200,0.22)' : 'rgba(255,240,200,0.3)'
      ctx.beginPath()
      ctx.arc(x, y, Math.max(0.7, r), 0, Math.PI * 2)
      ctx.fill()
      if (r > 1.1) ctx.stroke()
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.fillRect(x - r * 0.5, y - r * 0.55, Math.max(0.6, r * 0.45), Math.max(0.6, r * 0.45))
    }
    // under the head the beer is cloudy with fine bubbles: a soft band, so the head has no edge
    if (g.VF > 0.5) {
      const p0 = onLevel(a, 0, W.beerC)
      const p1 = onLevel(a, 0, W.beerC - 0.9)
      const sb = ctx.createLinearGradient(X(p0), Y(p0), X(p1), Y(p1))
      sb.addColorStop(0, 'rgba(255,232,176,0.5)')
      sb.addColorStop(1, 'rgba(255,232,176,0)')
      ctx.fillStyle = sb
      ctx.fillRect(-OUT * U, -RIM * U - 20 * U, 2 * OUT * U, (RIM + 20) * U)
    }
    // meniscus: a bright line where clear beer meets the wall and the air
    if (g.VF < 2) {
      const l = onLevel(a, -6, W.beerC)
      const r = onLevel(a, 6, W.beerC)
      ctx.strokeStyle = 'rgba(255,246,210,0.85)'
      ctx.lineWidth = 0.1 * U
      ctx.beginPath()
      ctx.moveTo(X(l), Y(l))
      ctx.lineTo(X(r), Y(r))
      ctx.stroke()
    }
    ctx.restore()
  }

  // foam head
  const hasFoam = g.VF > 0.15
  if (hasFoam) drawFoam(ctx, W, art, dpr)

  // wall film: the stream runs down the inside of the lower wall
  if (W.film > 0.02) {
    const c = W.beerC + 0.05
    const yS = (c + IN * Math.sin(a)) / Math.cos(a)
    const y1 = W.filmY
    if (y1 > yS) {
      const fw = 0.5 * Math.sqrt(g.flow) * W.film + 0.08
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(IN * U, -y1 * U)
      ctx.quadraticCurveTo((IN - fw * 1.1) * U, -(y1 - 0.4) * U, (IN - fw) * U, -(y1 - 1) * U)
      ctx.lineTo((IN - fw * 1.2) * U, -yS * U)
      ctx.lineTo(IN * U, -yS * U)
      ctx.closePath()
      const fg = ctx.createLinearGradient((IN - fw) * U, 0, IN * U, 0)
      fg.addColorStop(0, `rgba(255,214,110,${0.75 * W.film})`)
      fg.addColorStop(0.35, `rgba(240,170,40,${0.6 * W.film})`)
      fg.addColorStop(1, `rgba(176,104,8,${0.7 * W.film})`)
      ctx.fillStyle = fg
      ctx.fill()
      // a moving highlight
      ctx.strokeStyle = `rgba(255,244,200,${0.7 * W.film})`
      ctx.lineWidth = 0.07 * U
      ctx.setLineDash([0.9 * U, 0.5 * U])
      ctx.lineDashOffset = -W.t * 9 * U
      ctx.beginPath()
      ctx.moveTo((IN - fw * 0.75) * U, -(y1 - 0.6) * U)
      ctx.lineTo((IN - fw * 0.9) * U, -(yS + 0.2) * U)
      ctx.stroke()
      ctx.setLineDash([])
      // where it joins: a gentle ripple
      ctx.fillStyle = `rgba(255,236,170,${0.55 * W.film})`
      ctx.beginPath()
      ctx.ellipse((IN - fw - 0.25) * U, -yS * U, (fw + 0.5) * U, 0.14 * U, -a, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()

  // the stream and its crown, in screen space (behind the glass front)
  drawStream(ctx, W, W.nodes, true)
  ctx.fillStyle = 'rgba(255,226,150,0.9)'
  for (const d of W.crown) {
    ctx.beginPath()
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2)
    ctx.fill()
  }

  // ---- glass front
  ctx.save()
  glassFrame(ctx, L, th)
  drawGlassFront(ctx, W, hasBeer)
  ctx.restore()

  // the spill over the lip
  if (W.spill.length) drawStream(ctx, W, W.spill, false)

  drawBottle(ctx, W, art)
  if (W.cap.on) drawCap(ctx, W)

  if (o.readout && o.readout.alpha > 0) {
    const r = o.readout
    const rim = toWorld(L, 0, 0, RIM)
    ctx.save()
    ctx.globalAlpha = r.alpha
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = 'rgba(255,248,231,0.6)'
    ctx.font = '500 13px ui-sans-serif, system-ui, -apple-system, "PingFang SC", sans-serif'
    ctx.fillText(r.label, L.cx, rim.y - 7.6 * U)
    ctx.fillStyle = '#FFF3D6'
    ctx.shadowColor = 'rgba(255,170,60,0.45)'
    ctx.shadowBlur = 14
    ctx.font = '700 38px ui-sans-serif, system-ui, -apple-system, sans-serif'
    ctx.fillText(r.ratio, L.cx, rim.y - 4.6 * U)
    ctx.restore()
  }
}

export const ratioOf = (W: World) => {
  const f = foamPct(W.g)
  return fill(W.g) > 0.5 ? `${100 - f} : ${f}` : ''
}

function drawFoam(ctx: CanvasRenderingContext2D, W: World, art: Art, dpr: number) {
  const U = W.L.U
  const a = W.a
  ctx.save()
  // clip: the cavity, plus a dome above the rim that overhangs a little
  ctx.beginPath()
  ctx.rect(-IN * U, -RIM * U, 2 * IN * U, (RIM - FLOOR) * U)
  if (W.domeH > 0) ctx.roundRect(-(OUT + 0.12) * U, -(RIM + 6) * U, 2 * (OUT + 0.12) * U, 6.3 * U, [2.2 * U, 2.2 * U, 0, 0])
  ctx.clip()
  // the head: from a scalloped line along the beer up to the lumpy top
  const N = 96
  const path = new Path2D()
  const top: P[] = []
  for (let i = 0; i <= N; i++) {
    const s = 12 - (24 * i) / N
    top.push(onLevel(a, s, topAt(W, s)))
  }
  const bot: P[] = []
  for (let i = 0; i <= 144; i++) {
    const s = -12 + i / 6
    const sc = 0.14 * Math.abs(Math.sin(s * 6.9 + W.seed)) + 0.05 * Math.abs(Math.sin(s * 15.1 + 1))
    bot.push(onLevel(a, s, W.beerC - sc + 0.08))
  }
  bot.forEach((p, i) => (i ? path.lineTo(p.x * U, -p.y * U) : path.moveTo(p.x * U, -p.y * U)))
  top.forEach((p) => path.lineTo(p.x * U, -p.y * U))
  path.closePath()
  const fg = ctx.createLinearGradient(-IN * U, 0, IN * U, 0)
  fg.addColorStop(0, '#F6EAD0')
  fg.addColorStop(0.3, '#FFF8E7')
  fg.addColorStop(0.62, '#FFF6E2')
  fg.addColorStop(1, '#E8D3A6')
  ctx.fillStyle = fg
  ctx.fill(path)
  ctx.save()
  ctx.clip(path)
  // packed bubbles
  if (!art.pattern) art.pattern = ctx.createPattern(art.foam, 'repeat')
  if (art.pattern) {
    const sc = (0.62 * U) / 16 / dpr
    art.pattern.setTransform(new DOMMatrix().translate(0, -W.scroll * U * 40).scale(sc * dpr))
    ctx.globalAlpha = 0.9
    ctx.fillStyle = art.pattern
    ctx.fillRect(-(OUT + 1) * U, -(RIM + 7) * U, 2 * (OUT + 1) * U, (RIM + 7) * U)
    ctx.globalAlpha = 1
  }
  // shade: darker, creamier toward the beer; warm under the top
  const lo = onLevel(a, 0, W.beerC)
  const hi = onLevel(a, 0, topAt(W, 0))
  const sg = ctx.createLinearGradient(0, -lo.y * U, 0, -hi.y * U)
  const thick = Math.max(0.01, hi.y - lo.y)
  sg.addColorStop(0, 'rgba(214,170,96,0.55)')
  sg.addColorStop(Math.min(0.9, 0.9 / thick), 'rgba(233,211,164,0.32)')
  sg.addColorStop(Math.min(0.95, 2.2 / thick), 'rgba(255,248,231,0)')
  sg.addColorStop(1, 'rgba(255,255,255,0.1)')
  ctx.fillStyle = sg
  ctx.fillRect(-(OUT + 1) * U, -(RIM + 7) * U, 2 * (OUT + 1) * U, (RIM + 7) * U)
  // rim shadow on the right, light from the left
  const rg = ctx.createLinearGradient(-IN * U, 0, IN * U, 0)
  rg.addColorStop(0, 'rgba(160,120,60,0.18)')
  rg.addColorStop(0.18, 'rgba(160,120,60,0)')
  rg.addColorStop(0.75, 'rgba(160,120,60,0)')
  rg.addColorStop(1, 'rgba(140,100,40,0.3)')
  ctx.fillStyle = rg
  ctx.fillRect(-(OUT + 1) * U, -(RIM + 7) * U, 2 * (OUT + 1) * U, (RIM + 7) * U)
  // lit top: a soft highlight just under the lumpy edge
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 0.2 * U
  ctx.beginPath()
  top.forEach((p, i) => {
    const q = { x: p.x + 0.12 * Math.sin(a), y: p.y - 0.14 * Math.cos(a) }
    if (i) ctx.lineTo(q.x * U, -q.y * U)
    else ctx.moveTo(q.x * U, -q.y * U)
  })
  ctx.stroke()
  ctx.restore()
  // the boundary: rows of larger amber-tinted bubbles, never a line
  const rnd = mul(W.seed * 13 + 3)
  const churn = W.churn
  const span = surfaceSpan(a, W.beerC)
  const ROWS = [
    { h: -0.16, rmin: 0.05, rmax: 0.1, gap: 2.4, tint: 2 },
    { h: 0.0, rmin: 0.1, rmax: 0.3, gap: 1.6, tint: 0 },
    { h: 0.3, rmin: 0.09, rmax: 0.24, gap: 1.75, tint: 1 },
    { h: 0.6, rmin: 0.06, rmax: 0.14, gap: 2.3, tint: 1 },
  ]
  for (const row of ROWS) {
    for (let s = span[0] - 0.2; s < span[1] + 0.2; ) {
      const u = rnd()
      const r = row.rmin + u * u * (row.rmax - row.rmin)
      const jitter = churn * Math.sin(W.t * 11 + s * 3 + row.h * 7) * 0.12
      const hgt = W.beerC + row.h + (rnd() - 0.5) * 0.28 + jitter
      const top = topAt(W, s)
      s += r * row.gap + rnd() * 0.12
      if (rnd() < 0.12 || hgt + r * 0.6 > top) continue
      const p = onLevel(a, s, hgt)
      const x = p.x * U
      const y = -p.y * U
      const R = r * U
      const bg = ctx.createRadialGradient(x - R * 0.25, y - R * 0.3, R * 0.1, x, y, R)
      if (row.tint === 2) {
        bg.addColorStop(0, 'rgba(255,214,110,0.35)')
        bg.addColorStop(0.8, 'rgba(255,220,130,0.3)')
        bg.addColorStop(1, 'rgba(255,246,222,0.85)')
      } else if (row.tint === 0) {
        bg.addColorStop(0, 'rgba(250,196,86,0.8)')
        bg.addColorStop(0.72, 'rgba(232,160,44,0.75)')
        bg.addColorStop(1, 'rgba(255,246,222,0.95)')
      } else {
        bg.addColorStop(0, 'rgba(252,222,160,0.55)')
        bg.addColorStop(0.75, 'rgba(246,212,146,0.5)')
        bg.addColorStop(1, 'rgba(255,248,230,0.95)')
      }
      ctx.fillStyle = bg
      ctx.beginPath()
      ctx.arc(x, y, R, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,250,236,0.85)'
      ctx.lineWidth = Math.max(0.5, 0.04 * U)
      ctx.stroke()
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ctx.beginPath()
      ctx.arc(x - R * 0.38, y - R * 0.4, Math.max(0.5, R * 0.17), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

/** The level-coordinate span of the surface at height c inside the cavity. */
function surfaceSpan(a: number, c: number): [number, number] {
  const poly = below(a, c)
  let lo = Infinity
  let hi = -Infinity
  for (const p of poly)
    if (Math.abs(height(a, p.x, p.y) - c) < 1e-3) {
      const s = levelS(a, p.x, p.y)
      lo = Math.min(lo, s)
      hi = Math.max(hi, s)
    }
  return lo < hi ? [lo, hi] : [-IN, IN]
}

function mul(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function drawGlassFront(ctx: CanvasRenderingContext2D, W: World, hasBeer: boolean) {
  const U = W.L.U
  const a = W.a
  // walls
  for (const side of [-1, 1]) {
    const x0 = side === -1 ? -OUT : IN
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    ctx.fillRect(x0 * U, -RIM * U, (OUT - IN) * U, RIM * U)
    if (hasBeer) {
      // beer seen through the thick wall: a darker amber band with a bright inner edge
      const band = below(a, W.beerC, [
        { x: x0, y: FLOOR },
        { x: x0 + (OUT - IN), y: FLOOR },
        { x: x0 + (OUT - IN), y: RIM },
        { x: x0, y: RIM },
      ])
      if (band.length > 2) {
        ctx.beginPath()
        band.forEach((p, i) => (i ? ctx.lineTo(p.x * U, -p.y * U) : ctx.moveTo(p.x * U, -p.y * U)))
        ctx.closePath()
        ctx.fillStyle = side === -1 ? 'rgba(140,72,4,0.55)' : 'rgba(120,60,2,0.6)'
        ctx.fill()
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.32)'
    ctx.fillRect((side === -1 ? -OUT : OUT - 0.06) * U, -RIM * U, 0.06 * U, (RIM - 0.4) * U)
    ctx.fillStyle = 'rgba(255,255,255,0.16)'
    ctx.fillRect((side === -1 ? -IN - 0.04 : IN) * U, -RIM * U, 0.04 * U, (RIM - FLOOR) * U)
  }
  // solid base with a bright refracted line
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(-OUT * U, -FLOOR * U)
  ctx.lineTo(OUT * U, -FLOOR * U)
  ctx.lineTo(OUT * U, -0.3 * U)
  ctx.arcTo(OUT * U, 0, (OUT - 0.3) * U, 0, 0.3 * U)
  ctx.lineTo(-(OUT - 0.3) * U, 0)
  ctx.arcTo(-OUT * U, 0, -OUT * U, -0.3 * U, 0.3 * U)
  ctx.closePath()
  const bg = ctx.createLinearGradient(0, -FLOOR * U, 0, 0)
  bg.addColorStop(0, 'rgba(255,255,255,0.10)')
  bg.addColorStop(1, 'rgba(255,255,255,0.24)')
  ctx.fillStyle = bg
  ctx.fill()
  if (hasBeer) {
    const k = Math.min(1, W.g.VL / 15)
    const ag = ctx.createLinearGradient(-OUT * U, 0, OUT * U, 0)
    ag.addColorStop(0, `rgba(200,120,10,${0.5 * k})`)
    ag.addColorStop(0.5, `rgba(255,200,80,${0.65 * k})`)
    ag.addColorStop(1, `rgba(190,110,10,${0.5 * k})`)
    ctx.fillStyle = ag
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.fillRect(-IN * U, -FLOOR * U - 0.04 * U, 2 * IN * U, 0.09 * U)
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(0, -0.42 * U, (OUT - 0.3) * U, 0.3 * U, 0, 0, Math.PI)
  ctx.stroke()
  ctx.restore()
  // the printed fill line with its little fish, at 70% of the cavity
  const ly = FLOOR + 0.7 * (RIM - FLOOR)
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.62)'
  ctx.lineWidth = Math.max(1, 0.08 * U)
  ctx.beginPath()
  ctx.moveTo(0.3 * U, -ly * U)
  ctx.lineTo(1.9 * U, -ly * U)
  ctx.stroke()
  ctx.translate(2.75 * U, -ly * U)
  ctx.scale(0.36 * U, 0.36 * U)
  fish(ctx)
  ctx.lineWidth = 0.2
  ctx.stroke()
  ctx.restore()
  // condensation: a faint frost and the drops, below where the beer has stood
  if (hasBeer) {
    let k = 0
    for (const c of W.cond) k += Math.min(1, Math.max(0, c.cov - 1) / 1.5)
    k /= W.cond.length
    const frost = below(a, W.beerC - 0.3, [
      { x: -OUT, y: 0.3 },
      { x: OUT, y: 0.3 },
      { x: OUT, y: RIM },
      { x: -OUT, y: RIM },
    ])
    if (k > 0.01 && frost.length > 2) {
      ctx.beginPath()
      frost.forEach((p, i) => (i ? ctx.lineTo(p.x * U, -p.y * U) : ctx.moveTo(p.x * U, -p.y * U)))
      ctx.closePath()
      ctx.fillStyle = `rgba(255,246,226,${0.1 * Math.min(1, k * 2)})`
      ctx.fill()
    }
  }
  for (const c of W.cond) {
    if (c.cov < 0.8) continue
    const k = Math.min(1, (c.cov - 0.8) / 1.2)
    const x = c.x * U
    const y = -c.y * U
    const r = Math.max(0.8, c.r * U)
    ctx.fillStyle = `rgba(60,28,0,${0.38 * k})`
    ctx.beginPath()
    ctx.arc(x, y + r * 0.15, r, 0.1 * Math.PI, 0.9 * Math.PI)
    ctx.fill()
    ctx.fillStyle = `rgba(255,248,225,${0.3 * k})`
    ctx.beginPath()
    ctx.arc(x, y, r * 0.85, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = `rgba(255,255,255,${0.8 * k})`
    ctx.beginPath()
    ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.32, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const r of W.runs) {
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.lineWidth = r.r * U * 1.2
    ctx.beginPath()
    ctx.moveTo(r.x * U, -r.y0 * U)
    ctx.lineTo(r.x * U, -r.y * U)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,250,235,0.3)'
    ctx.beginPath()
    ctx.ellipse(r.x * U, -r.y * U, r.r * U, r.r * U * 1.3, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // foam rings left by each gulp: ragged lace on the inside
  if (W.rings.length) {
    const rr = mul(W.seed * 5 + 1)
    for (const y of W.rings) {
      for (let i = 0; i < 30; i++) {
        const x0 = -IN + 0.15 + (i / 30) * (2 * IN - 0.3) + (rr() - 0.5) * 0.15
        if (rr() < 0.2) continue
        ctx.fillStyle = `rgba(255,248,231,${0.3 + rr() * 0.3})`
        ctx.beginPath()
        ctx.ellipse(x0 * U, -(y + (rr() - 0.5) * 0.35) * U, (0.14 + rr() * 0.2) * U, (0.05 + rr() * 0.12) * U, (rr() - 0.5) * 0.6, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  // one long specular streak on the left, a thin one on the right inside
  const sg = ctx.createLinearGradient(0, -0.08 * RIM * U, 0, -0.8 * RIM * U)
  sg.addColorStop(0, 'rgba(255,255,255,0)')
  sg.addColorStop(0.15, 'rgba(255,255,255,0.62)')
  sg.addColorStop(0.75, 'rgba(255,255,255,0.55)')
  sg.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sg
  ctx.fillRect((-OUT + 0.18) * U, -0.8 * RIM * U, 0.3 * U, 0.72 * RIM * U)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect((-OUT + 0.6) * U, -0.62 * RIM * U, 0.1 * U, 0.4 * RIM * U)
  const s2 = ctx.createLinearGradient(0, -0.2 * RIM * U, 0, -0.9 * RIM * U)
  s2.addColorStop(0, 'rgba(255,255,255,0)')
  s2.addColorStop(0.5, 'rgba(255,255,255,0.24)')
  s2.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = s2
  ctx.fillRect((IN - 0.38) * U, -0.9 * RIM * U, 0.12 * U, 0.7 * RIM * U)
  // rim: the front half, drawn over the foam so the dome rises through it
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = Math.max(1, 0.08 * U)
  ctx.beginPath()
  ctx.ellipse(0, -RIM * U, OUT * U - 1, 0.42 * U, 0, 0, Math.PI)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(0, -RIM * U, IN * U, 0.36 * U, 0, 0, Math.PI)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.beginPath()
  ctx.ellipse(-(OUT - 0.8) * U, -(RIM - 0.25) * U, 0.6 * U, 0.08 * U, -0.15, 0, Math.PI * 2)
  ctx.fill()

  // foam that went over: blobs down the outside, their wet tracks, the mound at the base
  for (const si of [0, 1]) {
    const side = si === 1 ? 1 : -1
    if (W.track[si] < RIM - 0.2) {
      // the wet track a drip leaves: thin lace on the glass
      const tx = side * (OUT - 0.1) * U
      ctx.strokeStyle = 'rgba(255,246,226,0.32)'
      ctx.lineWidth = 0.3 * U
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(tx, -RIM * U)
      ctx.lineTo(tx + side * 0.06 * U, -Math.max(0.3, W.track[si]) * U)
      ctx.stroke()
    }
    if (W.mound[si] > 0) {
      const m = Math.min(2.6, 0.8 + W.mound[si] * 0.9)
      const cx = side * (OUT + 0.25)
      ctx.fillStyle = '#F1DFB8'
      ctx.beginPath()
      ctx.ellipse(cx * U, -0.05 * U, m * U, Math.min(1, 0.35 + m * 0.25) * U, 0, Math.PI, 2 * Math.PI)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,252,240,0.9)'
      ctx.beginPath()
      ctx.ellipse((cx - 0.2 * side) * U, -0.35 * U, m * 0.5 * U, 0.18 * U, 0, Math.PI, 2 * Math.PI)
      ctx.fill()
      ctx.strokeStyle = 'rgba(214,150,50,0.6)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(cx * U, -0.05 * U, m * U, 0.16 * U, 0, 0, Math.PI)
      ctx.stroke()
    }
  }
  for (const b of W.blobs) {
    // a drip that clings: a rivulet from the rim to a heavy head
    const sd = b.side
    const st = 1 + 0.5 * Math.min(1, b.v / 5)
    const hx = sd * (OUT + b.r * 0.25) * U
    const hy = -b.y * U
    const rx = b.r * U
    const ry = b.r * st * U
    const col = (k: number) => {
      const gg = ctx.createLinearGradient(hx - sd * rx, 0, hx + sd * rx, 0)
      gg.addColorStop(0, b.beer ? `rgba(255,216,110,${k})` : `rgba(255,253,244,${k})`)
      gg.addColorStop(0.6, b.beer ? `rgba(233,162,28,${k})` : `rgba(246,230,198,${k})`)
      gg.addColorStop(1, b.beer ? `rgba(169,101,10,${k})` : `rgba(214,188,136,${k})`)
      return gg
    }
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(0,0,0,0.13)'
    ctx.lineWidth = 0.5 * U
    ctx.beginPath()
    ctx.moveTo(sd * (OUT + 0.12) * U, -(RIM + 0.1) * U + 0.12 * U)
    ctx.lineTo(hx + sd * 0.12 * U, hy + 0.12 * U)
    ctx.stroke()
    ctx.fillStyle = 'rgba(0,0,0,0.13)'
    ctx.beginPath()
    ctx.ellipse(hx + sd * 0.12 * U, hy + 0.12 * U, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = col(1)
    ctx.lineWidth = 0.5 * U
    ctx.beginPath()
    ctx.moveTo(sd * (OUT + 0.02) * U, -(RIM + 0.1) * U)
    ctx.quadraticCurveTo(sd * (OUT + 0.06) * U, (hy - (RIM + 0.1) * U) / 2, hx, hy)
    ctx.stroke()
    ctx.fillStyle = col(1)
    ctx.beginPath()
    ctx.ellipse(hx, hy, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
    if (!b.beer) {
      ctx.fillStyle = 'rgba(176,138,74,0.25)'
      for (let i = 0; i < 5; i++) {
        ctx.beginPath()
        ctx.arc(hx + Math.sin(i * 2.3) * rx * 0.45, hy + Math.cos(i * 1.7) * ry * 0.45, rx * 0.14, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.beginPath()
    ctx.ellipse(hx - sd * rx * 0.35, hy - ry * 0.3, rx * 0.18, ry * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** A ribbon through the nodes (newest at the end), from the mouth to where it lands. */
function drawStream(ctx: CanvasRenderingContext2D, W: World, nodes: Node[], fromMouth: boolean) {
  const U = W.L.U
  if (!nodes.length) return
  const pts: { x: number; y: number; w: number }[] = []
  const last = nodes[nodes.length - 1]
  if (fromMouth && W.g.flow > 0.005) pts.push({ x: W.mouth.x, y: W.mouth.y, w: 0.62 * U * Math.sqrt(W.g.flow) })
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]
    const v = Math.hypot(n.vx, n.vy) / U
    const w = Math.max(fromMouth ? 0.3 : 0.16, (fromMouth ? 0.62 : 0.5) * Math.sqrt(n.f) * Math.sqrt(16 / Math.max(16, v))) * U
    pts.push({ x: n.x, y: n.y, w })
  }
  const fresh = W.t - W.land.t < 0.06
  if (fromMouth && fresh && W.land.kind) {
    const tail = pts[pts.length - 1]
    pts.push({ x: W.land.x, y: W.land.y, w: tail.w })
  }
  const minF = Math.min(...nodes.map((n) => n.f))
  if (pts.length < 2 || (last.f < 0.15 && minF < 0.15)) {
    // starting or stopping: separate drops
    ctx.fillStyle = 'rgba(236,166,32,0.92)'
    for (const n of nodes) {
      ctx.beginPath()
      ctx.ellipse(n.x, n.y, 0.16 * U, 0.22 * U, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    return
  }
  const edge = (k: number, off: number) => {
    const L: P[] = []
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      const q = pts[Math.min(pts.length - 1, i + 1)]
      const o = pts[Math.max(0, i - 1)]
      let dx = q.x - o.x
      let dy = q.y - o.y
      const d = Math.hypot(dx, dy) || 1
      dx /= d
      dy /= d
      L.push({ x: p.x - dy * p.w * k + dx * 0 + -dy * off * p.w, y: p.y + dx * p.w * k + dx * off * p.w })
    }
    return L
  }
  const ribbon = (k: number, off: number) => {
    const l = edge(k, off)
    const r = edge(-k, off)
    ctx.beginPath()
    smooth(l, true)
    r.reverse()
    smooth(r, false)
    ctx.closePath()
  }
  const smooth = (pp: P[], first: boolean) => {
    if (first) ctx.moveTo(pp[0].x, pp[0].y)
    else ctx.lineTo(pp[0].x, pp[0].y)
    for (let i = 1; i < pp.length - 1; i++) {
      const m = { x: (pp[i].x + pp[i + 1].x) / 2, y: (pp[i].y + pp[i + 1].y) / 2 }
      ctx.quadraticCurveTo(pp[i].x, pp[i].y, m.x, m.y)
    }
    ctx.lineTo(pp[pp.length - 1].x, pp[pp.length - 1].y)
  }
  // two passes: a wide dark amber under a narrow bright one
  ctx.fillStyle = 'rgba(176,106,8,0.92)'
  ribbon(0.5, 0)
  ctx.fill()
  const g0 = pts[0]
  const g1 = pts[pts.length - 1]
  const lg = ctx.createLinearGradient(g0.x, g0.y, g1.x, g1.y)
  lg.addColorStop(0, '#F2AE2A')
  lg.addColorStop(1, '#FFD064')
  ctx.fillStyle = lg
  ribbon(0.3, 0.06)
  ctx.fill()
  // highlight along the left side
  const hl = edge(0.32, 0.1)
  ctx.strokeStyle = 'rgba(255,244,205,0.92)'
  ctx.lineWidth = Math.max(0.9, 0.08 * U)
  ctx.lineCap = 'round'
  ctx.beginPath()
  smooth(hl.slice(fromMouth ? 1 : 0), true)
  ctx.stroke()
  // where it goes into foam: a churned collar hides the join
  if (fromMouth && fresh && W.land.kind === 1 && W.g.VF > 0.15) {
    ctx.fillStyle = 'rgba(255,248,228,0.95)'
    ctx.beginPath()
    ctx.ellipse(W.land.x, W.land.y + 0.05 * U, g1.w * 1.25, 0.22 * U, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(214,170,96,0.5)'
    ctx.beginPath()
    ctx.ellipse(W.land.x, W.land.y - 0.04 * U, g1.w * 0.7, 0.08 * U, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawBottle(ctx: CanvasRenderingContext2D, W: World, art: Art) {
  const U = W.L.U
  const b = art.bottle
  const bx = W.mouth.x + Math.cos(W.psi) * b.len * U
  const by = W.mouth.y + Math.sin(W.psi) * b.len * U
  const near = Math.max(0, 1 - Math.abs(by - (W.L.yT + 0.7 * U)) / (3 * U))
  if (near > 0) {
    ctx.save()
    ctx.translate(bx, W.L.yT + 0.75 * U)
    ctx.scale(1, 0.2)
    const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 3.2 * U)
    sg.addColorStop(0, `rgba(0,0,0,${0.55 * near})`)
    sg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = sg
    ctx.fillRect(-4 * U, -4 * U, 8 * U, 8 * U)
    ctx.restore()
  }
  const dpr = b.img.width / ((b.len + b.pad * 2) * U)
  ctx.save()
  ctx.translate(W.mouth.x, W.mouth.y)
  ctx.rotate(W.psi)
  ctx.drawImage(b.img, -b.pad * U, -(b.pad + b.R) * U, b.img.width / dpr, b.img.height / dpr)
  // the mouth when pouring: a dark opening
  if (W.g.flow > 0.01) {
    ctx.fillStyle = 'rgba(30,14,2,0.8)'
    ctx.beginPath()
    ctx.ellipse(0.02 * U, 0, 0.12 * U, 0.5 * U, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** The crown cap: lying on the table, or spinning through the air. Its teeth turn as it spins. */
function drawCap(ctx: CanvasRenderingContext2D, W: World) {
  const U = W.base.U
  const c = W.cap
  ctx.save()
  ctx.translate(c.x, c.y)
  if (c.landed) {
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    ctx.beginPath()
    ctx.ellipse(0.1 * U, 0.2 * U, 0.85 * U, 0.3 * U, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.scale(1, 0.42)
  } else ctx.rotate(c.rot * 0.3)
  // teeth
  ctx.fillStyle = '#9A7A2E'
  ctx.beginPath()
  for (let i = 0; i < 21; i++) {
    const a = c.rot + (i / 21) * Math.PI * 2
    const r = i % 1 === 0 ? 0.78 * U : 0.7 * U
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    const a2 = a + Math.PI / 21
    ctx.lineTo(Math.cos(a2) * 0.68 * U, Math.sin(a2) * 0.68 * U)
  }
  ctx.closePath()
  ctx.fill()
  const g = ctx.createRadialGradient(-0.2 * U, -0.25 * U, 0.05 * U, 0, 0, 0.66 * U)
  g.addColorStop(0, '#F4D77A')
  g.addColorStop(0.6, '#C9A23E')
  g.addColorStop(1, '#8A6A22')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, 0.64 * U, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#C8281E'
  ctx.lineWidth = 0.1 * U
  ctx.beginPath()
  ctx.arc(0, 0, 0.42 * U, 0, Math.PI * 2)
  ctx.stroke()
  ctx.save()
  ctx.rotate(c.rot)
  ctx.scale(0.18 * U, 0.18 * U)
  fish(ctx)
  ctx.strokeStyle = '#C8281E'
  ctx.lineWidth = 0.35
  ctx.stroke()
  ctx.restore()
  ctx.restore()
}
