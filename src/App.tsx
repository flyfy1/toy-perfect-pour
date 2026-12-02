// Perfect Pour / 满上 (pour.integ.life). Phase 1: the scene, the model and the scripted stills.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu } from './components/MoreMenu'
import { applyMeta } from './i18n'
import { startAnalytics } from './analytics'
import { startPour } from './pour'

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  const q = new URLSearchParams(location.search)
  const shot = import.meta.env.DEV ? q.get('shot') : null
  const [card, setCard] = useState<string | null>(null)

  useEffect(() => {
    applyMeta('pour')
    const seed = q.has('seed') ? Number(q.get('seed')) : undefined
    if (import.meta.env.DEV && shot) {
      let stop = () => {}
      let live = true
      void import('./shots').then(({ SHOTS }) => {
        if (!live || !SHOTS[shot]) return
        // `card`: the golden glass on the 倒酒技术鉴定书 (cards.ts pourDoc), shown full screen
        const onFrozen =
          shot === 'card'
            ? (snap: () => HTMLCanvasElement) =>
                void import('./card').then(async (m) => {
                  const cd = await m.makeCard('pour', { snap: snap(), data: { n: 1, k: 1, b: 70, f: 30, v: 1, t: 1, line: 1 } })
                  setCard(cd.url)
                  ;(window as unknown as { __ready?: boolean }).__ready = true
                })
            : undefined
        stop = startPour(ref.current!, {}, { seed, dpr: q.has('dpr') ? Number(q.get('dpr')) : undefined, script: SHOTS[shot](), onFrozen })
      })
      return () => ((live = false), stop())
    }
    startAnalytics('pour')
    return startPour(ref.current!, {}, { seed })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <>
      <canvas ref={ref} />
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#14110E] object-contain" />}
      {!(shot && q.has('bare')) && <MoreMenu current="pour" />}
    </>
  )
}
