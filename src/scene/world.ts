// Everything that moves: the model, the tilt and slosh, the bottle, the stream, bubbles, crown, spills.
// One fixed step (1/120 s) drives both the model and the picture, so a scripted shot is the same every time.
import { BOTTLE, clamp, fill, newGlass, smooth, step, STEP, type Glass } from '../model'
import { rngFrom, type Rng } from './bake'
import { D, FLOOR, height, IN, layout, level, levelS, onLevel, OUT, RIM, toLocal, toWorld, type Lay, type P } from './geo'

export type Node = { x: number; y: number; vx: number; vy: number; f: number }
export type Bub = { x: number; y: number; r: number; v: number; vmax: number; ph: number; cloud: boolean }
export type Drop = { x: number; y: number; vx: number; vy: number; r: number; floor: number; life: number }
export type Blob = { side: -1 | 1; y: number; r: number; v: number; vmax: number; beer: boolean }
export type Land = { kind: 0 | 1 | 2 | 3; x: number; y: number; lx: number; ly: number; s: number; t: number }
export type Cond = { x: number; y: number; r: number; cov: number }
export type Run = { x: number; y0: number; y: number; v: number; r: number }

export const NL = 13 // foam top control points
export const SPAN = 4.3 // level coordinate span of the control points, U

export type World = {
  L: Lay
  base: Lay // the layout before the slide and the drop
  ox: number // the glass slides in and out, px
  lift: number // the glass is lifted to drink, px
  rings: number[] // foam rings left by gulps, local y
  cap: { x: number; y: number; vx: number; vy: number; rot: number; vr: number; on: boolean; landed: boolean }
  rng: Rng
  seed: number
  g: Glass
  t: number
  on: boolean
  aim: number // tilt the finger asks for, degrees
  th: number // tilt now, degrees
  thRate: number
  phi: number // slosh, degrees (world angle of the surface)
  phiV: number
  a: number // surface angle against the glass, radians
  beerC: number
  foamC: number
  domeH: number
  mouth: P
  mouthV: P
  psi: number // direction from the mouth to the bottle's base, radians
  nodes: Node[]
  emitAcc: number
  land: Land
  spill: Node[]
  spillAcc: number
  bubs: Bub[]
  nuc: { x: number; y: number; next: number }[]
  crown: Drop[]
  blobs: Blob[]
  blobAcc: number
  blobNext: number
  blobSide: -1 | 1
  track: [number, number]
  mound: [number, number]
  puddle: { x: number; r: number; foam: number }
  lumps: number[]
  lumpBase: number[]
  scroll: number
  churn: number
  reduced: boolean
  capBounce: boolean
  film: number
  filmY: number
  cond: Cond[]
  runs: Run[]
  runNext: number
}

export function newWorld(w: number, h: number, seed: number): World {
  const rng = rngFrom(seed)
  const L = layout(w, h)
  const nuc = []
  for (let i = 0; i < 6; i++) {
    if (i < 4) nuc.push({ x: -3.1 + (i + rng() * 0.8) * 1.6, y: FLOOR + 0.08, next: rng() * 0.15 })
    else nuc.push({ x: (i === 4 ? -1 : 1) * (IN - 0.1), y: FLOOR + 1.2 + rng() * 3.5, next: rng() * 0.15 })
  }
  const cond: Cond[] = []
  for (let i = 0; i < 230; i++) {
    const big = rng() < 0.18
    cond.push({ x: -OUT + 0.12 + rng() * (2 * OUT - 0.24), y: 0.5 + Math.pow(rng(), 0.8) * (RIM - 1.1), r: big ? 0.13 + rng() * 0.09 : 0.05 + rng() * 0.08, cov: 0 })
  }
  const lumpBase = []
  for (let i = 0; i < NL; i++) lumpBase.push(0.05 + rng() * 0.32)
  const W0: World = {
    L, base: L, ox: 0, lift: 0, rings: [], rng, seed,
    cap: { x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, on: false, landed: false },
    g: newGlass(BOTTLE),
    t: 0, on: false, aim: 0, th: 0, thRate: 0, phi: 0, phiV: 0, a: 0,
    beerC: FLOOR, foamC: FLOOR, domeH: 0,
    mouth: { x: 0, y: 0 }, mouthV: { x: 0, y: 0 }, psi: 0,
    nodes: [], emitAcc: 0,
    land: { kind: 0, x: 0, y: 0, lx: 0, ly: 0, s: 0, t: -9 },
    spill: [], spillAcc: 0,
    bubs: [], nuc, crown: [],
    blobs: [], blobAcc: 0, blobNext: 0, blobSide: 1, track: [RIM, RIM], mound: [0, 0],
    puddle: { x: 0, r: 0, foam: 0 },
    lumps: new Array(NL).fill(0), lumpBase,
    scroll: 0, churn: 0, reduced: false, capBounce: false, film: 0, filmY: RIM,
    cond, runs: [], runNext: 2,
  }
  const idle = idlePose(W0)
  W0.mouth = idle.m
  W0.psi = idle.psi
  return W0
}

export function resize(W: World, w: number, h: number) {
  W.base = layout(w, h)
  place(W)
  if (W.cap.landed) Object.assign(W.cap, capRest(W))
  const idle = idlePose(W)
  if (!W.on && W.g.flow === 0) (W.mouth = idle.m), (W.psi = idle.psi)
}

const G = 1090 // gravity, U/s^2
const EXIT = 13 // stream speed out of the mouth, U/s

/** The glass's frame now: the slide, the lift, and the drop that keeps the low base edge on the table. */
export function place(W: World) {
  const B = W.base
  const th = W.th * D
  // the base's corners are rounded (0.3 U): when tipped, lower the glass so the corner still touches
  const r = 0.3 * B.U
  const drop = r * (Math.sin(Math.abs(th)) + Math.cos(th)) - r
  W.L = { ...B, cx: B.cx + W.ox, px: B.px + W.ox, py: B.py + drop - W.lift }
}

/** Where the cap lies on the table. */
export const capRest = (W: World) => ({ x: Math.max(1.6 * W.base.U, W.base.cx - 3 * W.base.U), y: W.base.yT + 2.6 * W.base.U })

/** Fly the cap off the bottle mouth (a new bottle). */
export function popCap(W: World) {
  const r = W.rng
  W.cap = { x: W.mouth.x, y: W.mouth.y, vx: -(6 + r() * 3) * W.base.U, vy: -(14 + r() * 4) * W.base.U, rot: 0, vr: 22, on: true, landed: false }
}

/** A clean glass: the bottle stays, the table is wiped. */
export function newGlassIn(W: World) {
  W.g = newGlass(W.g.bottle)
  W.nodes = []
  W.spill = []
  W.bubs = []
  W.crown = []
  W.blobs = []
  W.blobAcc = 0
  W.track = [RIM, RIM]
  W.mound = [0, 0]
  W.puddle = { x: 0, r: 0, foam: 0 }
  W.lumps.fill(0)
  W.film = 0
  W.rings = []
  W.runs = []
  for (const c of W.cond) c.cov = 0
  W.beerC = W.foamC = FLOOR
  W.domeH = 0
}

function idlePose(W: World) {
  const L = W.base
  // at rest it stands on the table, right of the glass
  return { m: { x: Math.min(L.w - 3.4 * L.U, L.cx + 12.3 * L.U), y: L.yT + 0.7 * L.U - 19.5 * L.U }, psi: 90 * D }
}

/** The pouring pose for the current tilt. */
function pourPose(W: World) {
  const th = W.th * D
  const k = smooth(8, 28, W.th)
  const mid = toWorld(W.L, th, 0, RIM)
  const lip = toWorld(W.L, th, IN - 0.6, RIM)
  // the top of the rim in world terms is the lower lip when tilted
  const rimY = Math.min(mid.y, lip.y)
  const x = mid.x + (lip.x - mid.x) * k
  const y = (k > 0.5 ? lip.y : rimY + (lip.y - rimY) * k) - (2 + 2 * k) * W.L.U
  const used = 1 - W.g.bottle / BOTTLE
  const elev = (34 + 40 * k + 14 * ((used * 3.3) % 1)) * D
  // the stream leaves along the axis and arcs; move the mouth so it lands where it should
  const v = EXIT * W.L.U
  const vx = -Math.cos(-elev) * v
  const vy = -Math.sin(-elev) * v
  const drop = 2 + (k > 0.5 ? 0.4 : Math.max(0.5, RIM - topAt(W, 0)))
  const tf = (-vy + Math.sqrt(vy * vy + 2 * G * W.L.U * drop * W.L.U)) / (G * W.L.U)
  return { m: { x: x - vx * tf * (1 - 0.5 * k), y }, psi: -elev }
}

/** Top of the contents (foam if any) at level coordinate s, in height units. */
export function topAt(W: World, s: number) {
  const f = W.g.VF > 0.15 ? W.foamC + lumpAt(W, s) : W.beerC
  let top = f
  if (W.domeH > 0) top += W.domeH * 1.45 * Math.pow(Math.max(0, 1 - (s / 4.1) ** 2), 0.55)
  if (W.land.kind === 1 && W.t - W.land.t < 0.08 && W.g.VF > 0.15) top -= 0.85 * W.g.flow * Math.exp(-(((s - W.land.s) / 0.55) ** 2))
  return Math.max(top, W.beerC)
}
export function lumpAt(W: World, s: number) {
  const u = clamp((s + SPAN) / (2 * SPAN), 0, 1) * (NL - 1)
  const i = Math.min(NL - 2, Math.floor(u))
  const f = u - i
  const e = f * f * (3 - 2 * f)
  const a = W.lumpBase[i] + W.lumps[i]
  const b = W.lumpBase[i + 1] + W.lumps[i + 1]
  const thin = clamp(W.g.VF / 6, 0, 1)
  return (a + (b - a) * e) * thin
}

export function tick(W: World, dt = STEP) {
  const { rng } = W
  W.t += dt
  // tilt: 90 ms lag while held, stands up in 250 ms on release
  const target = W.on ? W.aim : 0
  const prev = W.th
  W.th += (target - W.th) * (1 - Math.exp(-dt / (W.on ? 0.09 : 0.075)))
  const rate = (W.th - prev) / dt
  // slosh: a spring at 2.5 Hz, damping 0.4, kicked by changes in the tilt rate
  const om = 2 * Math.PI * 2.5
  W.phiV += (-om * om * W.phi - 2 * 0.4 * om * W.phiV) * dt + 0.35 * (rate - W.thRate)
  W.phi = clamp(W.phi + W.phiV * dt, -6, 6)
  W.thRate = rate
  if (W.reduced) (W.phi = 0), (W.phiV = 0)
  place(W)
  const L = W.L

  const g = W.g
  step(g, W.on, W.th, dt)
  const th = W.th * D
  W.a = th - W.phi * D
  W.beerC = level(W.a, g.VL)
  W.foamC = level(W.a, Math.min(100, fill(g)))
  W.domeH = fill(g) > 100 ? ((fill(g) - 100) / 100) * (RIM - FLOOR) : 0

  // the bottle follows its pose
  const pose = W.on || g.flow > 0 ? pourPose(W) : idlePose(W)
  const tau = W.on || g.flow > 0 ? 0.055 : 0.2
  const k = 1 - Math.exp(-dt / tau)
  const nx = W.mouth.x + (pose.m.x - W.mouth.x) * k
  const ny = W.mouth.y + (pose.m.y - W.mouth.y) * k
  W.mouthV = { x: (nx - W.mouth.x) / dt, y: (ny - W.mouth.y) / dt }
  W.mouth = { x: nx, y: ny }
  W.psi += (pose.psi - W.psi) * k

  // the stream: nodes leave the mouth with its velocity and fall
  const U = L.U
  const far = Math.hypot(pose.m.x - W.mouth.x, pose.m.y - W.mouth.y) > 1.2 * U
  if (g.flow > 0.005 && !far) {
    W.emitAcc += dt
    while (W.emitAcc >= 1 / 60) {
      W.emitAcc -= 1 / 60
      const out = EXIT * U * (0.55 + 0.45 * g.flow)
      W.nodes.push({ x: W.mouth.x, y: W.mouth.y, vx: W.mouthV.x * 0.35 - Math.cos(W.psi) * out, vy: W.mouthV.y * 0.35 - Math.sin(W.psi) * out, f: g.flow })
    }
  }
  const fresh = (kind: number) => W.land.kind === kind && W.t - W.land.t < 0.06
  for (let i = W.nodes.length - 1; i >= 0; i--) {
    const n = W.nodes[i]
    n.vy += G * U * dt
    n.x += n.vx * dt
    n.y += n.vy * dt
    const p = toLocal(L, th, n.x, n.y)
    let kind: 0 | 1 | 2 | 3 = 0
    if (Math.abs(p.x) < IN && p.y < RIM && height(W.a, p.x, p.y) <= topAt(W, levelS(W.a, p.x, p.y))) kind = 1
    else if (p.x >= IN - 0.12 && p.x < OUT && p.y > FLOOR && p.y < RIM) kind = 2
    else if (n.y >= L.yT + 0.6 * U) kind = 3
    else if (Math.abs(W.thRate) > 15 && p.y < RIM && p.x >= OUT) {
      // the glass swung away under the stream: these drops catch the rim and run in
      W.nodes.splice(0, i + 1)
      break
    }
    if (kind) {
      const s = levelS(W.a, p.x, p.y)
      let lp = p
      if (kind === 1) lp = onLevel(W.a, s, topAt(W, s))
      if (kind === 2) lp = { x: IN, y: p.y }
      const wp = kind === 3 ? { x: n.x, y: L.yT + 0.6 * U } : toWorld(L, th, lp.x, lp.y)
      W.land = { kind, x: wp.x, y: wp.y, lx: lp.x, ly: lp.y, s, t: W.t }
      if (kind === 3) {
        puddleAdd(W, n.x, 0.5 * n.f)
      }
      W.nodes.splice(0, i + 1)
      break
    }
  }
  if (W.nodes.length > 40) W.nodes.splice(0, W.nodes.length - 40)

  // plunge: crown, cloud, lumps, churn
  const hn = clamp((2 + 15 * (1 - Math.min(1, fill(g) / 100))) / 17, 0, 1)
  if (fresh(1)) {
    W.churn = Math.min(1, W.churn + dt * 4)
    const nCrown = 30 * g.flow * dt * (0.4 + hn)
    for (let c = nCrown + rng(); c >= 1; c--) {
      if (W.crown.length > 70) break
      const dir = rng() < 0.5 ? -1 : 1
      const up = (6 + rng() * 8) * U * (0.45 + 0.55 * hn)
      W.crown.push({ x: W.land.x + dir * rng() * 0.3 * U, y: W.land.y, vx: dir * (1.5 + rng() * 3.5) * U, vy: -up, r: (0.1 + rng() * 0.12) * U, floor: W.land.y + 0.25 * U, life: 1 })
    }
    const nCloud = 70 * g.flow * dt
    for (let c = nCloud + rng(); c >= 1; c--) {
      if (W.bubs.length >= 260) break
      const s = W.land.s + (rng() - 0.5) * 1.2
      const pp = onLevel(W.a, s, W.beerC - 0.25 - rng() * 0.3)
      W.bubs.push({ x: pp.x, y: pp.y, r: 0.05 + rng() * 0.15, v: -(13 + rng() * 9 * (0.5 + hn)), vmax: 6 + rng() * 8, ph: rng() * 6, cloud: true })
    }
    const u = clamp((W.land.s + SPAN) / (2 * SPAN), 0, 1) * (NL - 1)
    for (let i = 0; i < NL; i++) W.lumps[i] = Math.min(0.55, W.lumps[i] + dt * 1.4 * Math.exp(-((i - u) ** 2) / 2))
  } else W.churn = Math.max(0, W.churn - dt * 1.5)
  for (let i = 0; i < NL; i++) W.lumps[i] *= Math.exp(-dt / 2)
  if (g.foaming > 0) W.scroll += 0.2 * dt
  // wall film
  if (fresh(2)) (W.film = Math.min(1, W.film + dt * 10)), (W.filmY = W.land.ly)
  else W.film = Math.max(0, W.film - dt * 3)

  // crown droplets
  for (let i = W.crown.length - 1; i >= 0; i--) {
    const d = W.crown[i]
    d.vy += G * U * dt
    d.x += d.vx * dt
    d.y += d.vy * dt
    d.life -= dt
    if ((d.vy > 0 && d.y > d.floor) || d.life <= 0) W.crown.splice(i, 1)
  }

  // bubbles: six nucleation threads, the plunge cloud
  const ux = -Math.sin(th)
  const uy = Math.cos(th)
  for (const n of W.nuc) {
    n.next -= dt
    if (n.next > 0) continue
    n.next = 0.055 + rng() * 0.05
    if (height(W.a, n.x, n.y) < W.beerC - 0.25 && W.bubs.length < 260) W.bubs.push({ x: n.x, y: n.y, r: 0.055, v: 3, vmax: 9, ph: rng() * 6, cloud: false })
  }
  for (let i = W.bubs.length - 1; i >= 0; i--) {
    const b = W.bubs[i]
    if (b.cloud) b.v = Math.min(b.vmax, b.v + 75 * dt)
    else {
      b.v = Math.min(b.vmax, b.v + 4 * dt)
      b.r = Math.min(0.12, b.r + 0.014 * dt)
    }
    b.ph += dt * 9
    const wob = Math.cos(b.ph) * 0.35 * dt * (b.cloud ? 2 : 1)
    b.x += ux * b.v * dt + Math.cos(th) * wob
    b.y += uy * b.v * dt + Math.sin(th) * wob
    if (Math.abs(b.x) > IN - b.r || b.y < FLOOR || height(W.a, b.x, b.y) > W.beerC - b.r * 0.5) W.bubs.splice(i, 1)
  }

  // excess: over the lower lip onto the table, or foam blobs down the outside
  if (g.spilt > 0) {
    if (W.th >= 8) {
      W.spillAcc += g.spilt
      if (W.spillAcc > 0.02) {
        const lip = toWorld(L, th, OUT, RIM)
        const ox = Math.cos(th) * 2.4 * U
        const oy = Math.sin(th) * 2.4 * U
        W.spill.push({ x: lip.x, y: lip.y, vx: ox, vy: oy, f: clamp(W.spillAcc * 12, 0.15, 0.7) })
        W.spillAcc = 0
      }
    } else {
      W.blobAcc += g.spilt * 5
      if (W.blobAcc > 1.2 && W.t >= W.blobNext) {
        W.blobs.push({ side: W.blobSide, y: RIM - 0.1, r: 0.42 + Math.min(0.25, W.blobAcc * 0.05) + rng() * 0.12, v: 1, vmax: 4 + rng() * 3, beer: g.VF < 4 })
        W.blobSide = W.blobSide === 1 ? -1 : 1
        W.blobAcc = 0
        W.blobNext = W.t + 0.42 + rng() * 0.2
      }
    }
  }
  for (let i = W.spill.length - 1; i >= 0; i--) {
    const n = W.spill[i]
    n.vy += G * U * dt
    n.x += n.vx * dt
    n.y += n.vy * dt
    if (n.y >= L.yT + 0.6 * U) {
      puddleAdd(W, n.x, 1.2)
      W.spill.splice(0, i + 1)
      break
    }
  }
  for (let i = W.blobs.length - 1; i >= 0; i--) {
    const b = W.blobs[i]
    b.v = Math.min(b.vmax, b.v + 5 * dt)
    b.y -= b.v * dt
    const si = b.side === 1 ? 1 : 0
    W.track[si] = Math.min(W.track[si], b.y)
    if (b.y <= b.r * 0.6) {
      W.mound[si] += b.r
      W.blobs.splice(i, 1)
    }
  }

  // condensation: drops fade in where the beer has stood behind them for 1.5 s
  for (const c of W.cond) {
    const under = height(th, c.x, c.y) < W.beerC - 0.2 && c.y > FLOOR - 0.6
    c.cov = under ? c.cov + dt : Math.max(0, c.cov - dt * 0.3)
  }
  capTick(W, dt)
  W.runNext -= dt
  if (W.runNext <= 0) {
    W.runNext = 2 + rng() * 2
    const big = W.cond.filter((c) => c.r > 0.12 && c.cov > 2)
    if (big.length) {
      const c = big[Math.floor(rng() * big.length)]
      W.runs.push({ x: c.x, y0: c.y, y: c.y, v: 0, r: c.r })
      c.cov = -3
    }
  }
  for (const r of W.runs) {
    if (r.y0 - r.y > 1 + (r.r - 0.12) * 30 || r.y < FLOOR + 0.4) continue
    r.v += 3 * dt
    r.y -= r.v * dt
    for (const c of W.cond) if (Math.abs(c.x - r.x) < r.r + c.r && c.y < r.y0 && c.y > r.y - r.r && c.cov > 0) c.cov = -3
  }
}

function capTick(W: World, dt: number) {
  const c = W.cap
  if (!c.on) return
  if (!c.landed) {
    c.vy += G * W.base.U * dt * 0.9
    c.x += c.vx * dt
    c.y += c.vy * dt
    c.rot += c.vr * dt
    const rest = capRest(W)
    if (c.vy > 0 && c.y >= rest.y) {
      if (c.vy > 4 * W.base.U) {
        c.vy *= -0.32
        c.vx *= 0.5
        c.vr *= 0.6
        c.y = rest.y
        W.capBounce = true
      } else Object.assign(c, rest, { vx: 0, vy: 0, landed: true })
    }
  } else {
    c.rot += c.vr * dt
    c.vr *= Math.exp(-dt * 2.2)
  }
}

function puddleAdd(W: World, x: number, amt: number) {
  const p = W.puddle
  if (p.r === 0) p.x = x
  p.r = Math.min(9, Math.sqrt(p.r * p.r + amt * 0.5))
}
