// Perfect Pour / 满上 (pour.integ.life). WIP: phase 1 scene not built yet; this shell only
// wires meta, analytics and the shared pills so the repo typechecks and builds.
import { useEffect, useRef } from 'react'
import { MoreMenu } from './components/MoreMenu'
import { applyMeta } from './i18n'
import { startAnalytics } from './analytics'

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    applyMeta('pour')
    startAnalytics('pour')
  }, [])
  return (
    <>
      <canvas ref={ref} />
      <MoreMenu current="pour" />
    </>
  )
}
