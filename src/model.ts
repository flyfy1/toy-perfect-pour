// Perfect Pour: the three-number model (pour.md section 1, run in /tmp/agent-tasks/toys-batch3/pour-sim.mjs).
// Beer VL, foam VF (the room it takes) and the bottle; the glass holds 100. Pure, fixed step, no drawing.

export const W = 7.4 // cavity width, U
export const H = 15 // cavity height, U
const MOUTH = 2 // bottle mouth above the rim, U
const RATE = 31 // units a second at full flow
const E = 5 // foam takes five times the room of its beer
const SETTLE = 0.08 // foam lost a second when not fed
const DOME = 6 // foam allowed above the rim, upright
export const BOTTLE = 330 // one bottle is 3.3 glasses
export const STEP = 1 / 120
const D = Math.PI / 180

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
/** What a glass tilted by `deg` holds before the level reaches the lower lip. */
export const cap = (deg: number) => 100 * (1 - (W * Math.tan(deg * D)) / (2 * H))
/** Foam allowed above the rim at this tilt. */
export const dome = (deg: number) => DOME * (1 - smooth(0, 8, deg))

export type Glass = {
  VL: number
  VF: number
  poured: number
  lip: number
  over: number
  flow: number
  /** foam made this step (for the picture: the cloud and the head's churn) */
  foaming: number
  /** spilled this step, beer-equivalent */
  spilt: number
  /** wall share this step */
  w: number
  bottle: number
  secs: number
  tops: number
  maxTilt: number
}

export const newGlass = (bottle = BOTTLE): Glass => ({ VL: 0, VF: 0, poured: 0, lip: 0, over: 0, flow: 0, foaming: 0, spilt: 0, w: 0, bottle, secs: 0, tops: 0, maxTilt: 0 })

export const fill = (g: Glass) => g.VL + g.VF

/** One fixed step. `on`: the finger is down; `deg`: the glass tilt now. */
export function step(g: Glass, on: boolean, deg: number, dt = STEP) {
  g.flow = clamp(g.flow + (on && g.bottle > 0 ? dt / 0.25 : -dt / 0.12), 0, 1)
  g.foaming = 0
  g.spilt = 0
  g.w = smooth(8, 28, deg)
  if (g.flow > 0) {
    const hn = clamp((MOUTH + H * (1 - Math.min(1, fill(g) / 100))) / (MOUTH + H), 0, 1)
    const phi = (0.16 + 0.16 * hn) * (1 - g.w) + 0.015 * g.w
    const dV = Math.min(RATE * g.flow * dt, g.bottle)
    g.bottle -= dV
    g.poured += dV
    g.VL += (1 - phi) * dV
    g.VF += E * phi * dV
    g.foaming = (E * phi * dV) / dt
    g.secs += dt
    if (deg > g.maxTilt) g.maxTilt = deg
  } else {
    const loss = g.VF * SETTLE * dt
    g.VF -= loss
    g.VL += loss / E
  }
  // excess over what the tilt allows plus the dome leaves, foam first
  let ex = g.VL + g.VF - (cap(deg) + dome(deg))
  if (ex > 0) {
    const f = Math.min(ex, g.VF)
    g.VF -= f
    ex -= f
    g.VL -= ex
    const eq = f / E + ex
    g.spilt += eq
    if (deg >= 8) g.lip += eq
    else g.over += eq
  }
  const c = cap(deg)
  if (g.VL > c) {
    const e = g.VL - c
    g.VL -= e
    g.spilt += e
    if (deg >= 8) g.lip += e
    else g.over += e
  }
}

export type Verdict = 'table' | 'overflow' | 'short' | 'allfoam' | 'foamy' | 'golden' | 'fine' | 'flat'
/** The same order as cards.ts POUR_VERDICTS (the card's `v` is the index + 1); kept here so the main bundle does not pull in cards.ts. */
export const POUR_VERDICTS = ['golden', 'flat', 'foamy', 'allfoam', 'overflow', 'short', 'table', 'fine'] as const

export const foamPct = (g: Glass) => Math.round((100 * g.VF) / (fill(g) || 1))

export function verdict(g: Glass): Verdict {
  const f = Math.round(fill(g))
  const foam = foamPct(g)
  if (g.lip >= 0.15 * g.poured) return 'table'
  if (g.over > 0.5) return 'overflow'
  if (f < 70) return 'short'
  if (foam >= 50) return 'allfoam'
  if (foam >= 36) return 'foamy'
  if (foam >= 22) return 'golden'
  if (foam < 10) return 'flat'
  return 'fine'
}

/** The printed fish line, as a share of the cavity. */
export const LINE = 70
/** On the line: a golden with the beer within 2 units of the fish line. */
export const onLine = (g: Glass) => Math.abs(g.VL - LINE) <= 2
