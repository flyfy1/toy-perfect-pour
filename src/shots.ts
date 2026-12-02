// Dev only: the scripted acceptance stills (pour.md section 8), ?seed=7&shot=<name>.
import { fill } from './model'
import type { Script } from './pour'
import type { World } from './scene/world'

const hold = (aim: number) => (W: World) => {
  W.on = true
  W.aim = aim
}

const SWITCH = Number(new URLSearchParams(location.search).get('gx') ?? 50)

function golden(): Script {
  // the sim's row: 40 degrees to 45% full, stand it up, fill to the rim, then the verdict pause
  let phase = 0
  let tEnd = 0
  return {
    T: 12,
    readout: true,
    step(W) {
      if (phase === 0) {
        W.on = true
        W.aim = 40
        if (fill(W.g) >= SWITCH) phase = 1
      } else if (phase === 1) {
        W.aim = 0
        if (fill(W.g) >= 99.5) (phase = 2), (W.on = false), (tEnd = W.t)
      } else if (W.t - tEnd >= 0.9) return true
    },
  }
}

export const SHOTS: Record<string, () => Script> = {
  empty: () => ({ T: 0.6, step: () => {} }),
  wall: () => ({ T: 1.5, step: hold(40) }),
  plunge: () => ({ T: 1.2, step: hold(0) }),
  golden,
  card: golden,
  over: () => ({
    T: 4.6,
    step(W) {
      W.on = W.t < 2.6
      W.aim = 0
    },
  }),
}
