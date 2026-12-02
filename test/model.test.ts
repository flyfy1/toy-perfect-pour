// node --test test/  (Node 23+ strips the types). Every row of pour.md section 1, and volume conservation.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cap, fill, foamPct, newGlass, onLine, step, verdict, STEP, type Glass } from '../src/model.ts'

type Cmd = { pour?: boolean; th?: number; done?: boolean }
function run(script: (g: Glass, t: number) => Cmd, T = 40) {
  const g = newGlass(1e9)
  let t = 0
  let t0 = -1
  for (; t < T; t += STEP) {
    let c = script(g, t)
    if (c.done) {
      if (t0 < 0) t0 = t
      if (t - t0 >= 0.9) break
      c = { pour: false, th: 0 }
    }
    step(g, !!c.pour, c.th ?? 0)
  }
  return g
}
const full = (g: Glass) => fill(g) >= 99.5
const limit = (g: Glass, from: number) => {
  let th = from
  while (th > 0 && cap(th) < fill(g) + 1.5) th -= 0.5
  return th
}
const ratio = (g: Glass) => `${100 - foamPct(g)}:${foamPct(g)}`

test('upright, stop at the rim: 40:60 allfoam', () => {
  const g = run((g) => (full(g) ? { done: true } : { pour: true }))
  assert.equal(ratio(g), '40:60')
  assert.equal(verdict(g), 'allfoam')
})
test('upright, hold 4.5 s: overflow', () => {
  const g = run((_, t) => (t > 4.5 ? { done: true } : { pour: true }))
  assert.equal(verdict(g), 'overflow')
})
test('17 deg forced upright: 54:46 foamy', () => {
  const g = run((g) => (full(g) ? { done: true } : { pour: true, th: limit(g, 17) }))
  assert.equal(ratio(g), '54:46')
  assert.equal(verdict(g), 'foamy')
})
test('17 deg, wait 6 s, top up: golden 65:35', () => {
  let ph = 0
  let t0 = 0
  const g = run((g, t) => {
    if (ph === 0) {
      if (full(g)) (ph = 1), (t0 = t)
      return { pour: true, th: limit(g, 17) }
    }
    if (ph === 1) {
      if (t - t0 > 6) ph = 2
      return {}
    }
    return full(g) ? { done: true } : { pour: true, th: limit(g, 40) }
  })
  assert.equal(ratio(g), '65:35')
  assert.equal(verdict(g), 'golden')
})
const straighten = (X: number) => {
  let t1 = -1
  return run((g, t) => {
    if (full(g)) return { done: true }
    if (t1 < 0 && fill(g) >= X) t1 = t
    return { pour: true, th: t1 < 0 ? 40 : 40 * (1 - Math.min(1, (t - t1) / 0.4)) }
  })
}
for (const [X, r, v] of [[35, '65:35', 'golden'], [45, '70:30', 'golden'], [60, '77:23', 'golden'], [70, '82:18', 'fine']] as const)
  test(`40 deg to ${X}%, stand up, fill: ${r} ${v}`, () => {
    const g = straighten(X)
    assert.equal(ratio(g), r)
    assert.equal(verdict(g), v)
    if (X === 45) assert.ok(onLine(g), `beer ${g.VL} on the line`)
  })
test('40 deg forced upright: 88:12 fine', () => {
  const g = run((g) => (full(g) ? { done: true } : { pour: true, th: limit(g, 40) }))
  assert.equal(ratio(g), '88:12')
  assert.equal(verdict(g), 'fine')
})
test('30 deg to 80%, cheers: flat', () => {
  const g = run((g) => (fill(g) >= 80 ? { done: true } : { pour: true, th: 30 }))
  assert.equal(ratio(g), '92:8')
  assert.equal(verdict(g), 'flat')
})
test('40 deg for 1.6 s: short', () => {
  const g = run((_, t) => (t > 1.6 ? { done: true } : { pour: true, th: 40 }))
  assert.equal(verdict(g), 'short')
})
test('40 deg for 4 s: table', () => {
  const g = run((_, t) => (t > 4 ? { done: true } : { pour: true, th: 40 }))
  assert.equal(verdict(g), 'table')
  assert.ok(g.lip > g.poured / 4)
})
test('more tilt, less foam', () => {
  const foams = [0, 12, 17, 20, 22, 24, 28].map((th) => foamPct(run((g) => (full(g) ? { done: true } : { pour: true, th: limit(g, th) }))))
  assert.deepEqual(foams, [60, 57, 46, 36, 28, 20, 12])
})
test('volume is conserved', () => {
  let ph = 0
  const g = run((g, t) => {
    if (ph === 0 && t > 4.5) ph = 1
    return ph ? { done: true } : { pour: true, th: t < 2 ? 40 : 0 }
  })
  // poured = beer + foam/5 + everything that left the glass
  assert.ok(Math.abs(g.poured - (g.VL + g.VF / 5 + g.lip + g.over)) < 1e-6, `${g.poured} vs ${g.VL + g.VF / 5 + g.lip + g.over}`)
})
