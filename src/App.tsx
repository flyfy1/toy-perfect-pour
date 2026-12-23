// Perfect Pour / 满上 (pour.integ.life): hold to pour, slide to tilt the glass, aim for seven parts beer to three of foam.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu, pillClass } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { applyMeta, t, tx } from './i18n'
import { startAnalytics, track } from './analytics'
import { trackLanding } from './share'
import { startPour, type PourApi } from './pour'

const Q = new URLSearchParams(location.search)
const SHOT = import.meta.env.DEV ? Q.get('shot') : null
const OG = !!SHOT && Q.get('og') === '1'

type Lines = { text: string[]; id: number }

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  const api = useRef<PourApi | null>(null)
  const [touched, setTouched] = useState(false)
  const [pill, setPill] = useState<'cheers' | 'drink' | null>(null)
  const [lines, setLines] = useState<Lines | null>(null)
  const [count, setCount] = useState<{ n: number; k: number } | null>(null)
  const [card, setCard] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    applyMeta('pour')
    const seed = Q.has('seed') ? Number(Q.get('seed')) : undefined
    if (import.meta.env.DEV && SHOT) {
      let live = true
      void import('./shots').then(({ SHOTS }) => {
        if (!live || !SHOTS[SHOT]) return
        // `card`: the golden glass on the 倒酒技术鉴定书 (cards.ts pourDoc), shown full screen
        const onFrozen =
          SHOT === 'card'
            ? (snap: () => HTMLCanvasElement) =>
                void import('./card').then(async (m) => {
                  const cd = await m.makeCard('pour', { snap: snap(), data: { n: 1, k: 1, b: 70, f: 30, v: 1, t: 1, line: 1 } })
                  setCard(cd.url)
                  ;(window as unknown as { __ready?: boolean }).__ready = true
                })
            : undefined
        api.current = startPour(ref.current!, {}, { seed, dpr: Q.has('dpr') ? Number(Q.get('dpr')) : undefined, script: SHOTS[SHOT](), onFrozen })
      })
      return () => void (live = false)
    }
    startAnalytics('pour')
    trackLanding()
    const g = startPour(
      ref.current!,
      {
        onFirst() {
          setTouched(true)
          track('play_start')
        },
        onPill: setPill,
        onCount: (n, k) => setCount({ n, k }),
        onLines(text) {
          window.clearTimeout(timer.current)
          if (!text.length) return setLines(null)
          setLines({ text, id: performance.now() })
          timer.current = window.setTimeout(() => setLines(null), 3200 + 900 * (text.length - 1))
        },
      },
      { seed },
    )
    api.current = g
    return () => g.dispose()
  }, [])

  const ui = !SHOT
  return (
    <>
      <canvas ref={ref} />
      {OG && (
        <div className="pointer-events-none fixed inset-y-0 left-0 flex w-[40%] flex-col justify-center gap-3 pl-[5%] text-[#FFF3D6]">
          <div className="text-[64px] font-extrabold leading-none tracking-tight">{t('name_pour')}</div>
          <div className="text-[24px] leading-snug whitespace-nowrap text-[#FFF3D6]/75">{t('hint_pour')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#F5B92E]">pour.integ.life</div>
        </div>
      )}
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#14110E] object-contain" />}
      {ui && count && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none">
          <span className={`${pillClass('pour')} tabular-nums`}>{tx('pour_count', { n: count.n, k: count.k })}</span>
        </div>
      )}
      {ui && lines && (
        <div key={lines.id} className="knock-toast pointer-events-none fixed inset-x-0 top-[4.25rem] z-10 flex flex-col items-center gap-1 px-6 text-center select-none">
          {lines.text.map((l, i) => (
            <span key={i} className={i ? 'max-w-[340px] text-[14px] text-[#F6D98B]/85' : 'max-w-[340px] text-[17px] font-medium tracking-wide text-[#FFF3D6]'}>
              {l}
            </span>
          ))}
        </div>
      )}
      {ui && pill && (
        <div className="fixed right-[112px] bottom-[4.5rem] z-10 select-none" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => (pill === 'drink' ? api.current?.drink() : api.current?.cheers())} className={`${pillClass('pour')} px-5 text-[15px]`}>
            {t(pill === 'drink' ? 'pour_drink' : 'pour_cheers')}
          </button>
        </div>
      )}
      {ui && <Hint text={t('hint_pour')} hidden={touched} toy="pour" />}
      {!(SHOT && (Q.has('bare') || OG)) && <MoreMenu current="pour" />}
    </>
  )
}
