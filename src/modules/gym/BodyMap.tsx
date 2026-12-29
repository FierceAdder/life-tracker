import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { REGIONS, type RegionId } from '../../lib/gym'
import { Button, calm } from '../../ui'
import body from './body.json'
import { createFigure, type Figure, type Levels } from './figure'

type Props = {
  levels: Record<RegionId, number>
  /** What the figure shows, in words. */
  label: string
  /** Front and back next to each other, standing still: for the dashboard. */
  pair?: boolean
  onPick?: (id: RegionId) => void
}

const TILT = .06
const all = (levels: Levels): Levels => ({ ...levels, obliques: levels.abs, tibialis: levels.calves })

export default function BodyMap({ levels, label, pair, onPick }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const figure = useRef<Figure | null>(null)
  const [flat, setFlat] = useState(false)
  const [back, setBack] = useState(false)
  // Everything that moves lives outside React: angle, where it is heading, speed, and the brightness on screen.
  const live = useRef({ angle: pair || calm() ? 0 : -.7, target: 0 as number | null, speed: 0, shown: null as Levels | null, goal: all(levels), frame: 0, last: 0 })

  const step = useRef((_time: number) => {})
  step.current = time => {
    const s = live.current
    const f = figure.current
    s.frame = 0
    if (!f) return
    const dt = Math.min(32, s.last ? time - s.last : 16) / 1000
    s.last = time
    let moving = false
    if (s.target !== null) {
      // A spring without bounce, so a press on Front or Back can take over from a throw at any moment.
      s.speed += ((s.target - s.angle) * 60 - s.speed * 15.5) * dt
      s.angle += s.speed * dt
      if (Math.abs(s.target - s.angle) < .002 && Math.abs(s.speed) < .01) { s.angle = s.target; s.speed = 0; s.target = null } else moving = true
    } else if (s.speed) {
      s.angle += s.speed * dt
      s.speed *= Math.exp(-3.2 * dt)
      if (Math.abs(s.speed) < .02) s.speed = 0
      else moving = true
    }
    const before = s.shown
    if (!before || Object.keys(s.goal).some(id => Math.abs(s.goal[id] - before[id]) > .004)) {
      const part = !before || calm() ? 1 : 1 - Math.exp(-9 * dt)
      s.shown = Object.fromEntries(Object.entries(s.goal).map(([id, to]) => [id, (before?.[id] ?? 0) + (to - (before?.[id] ?? 0)) * part]))
      f.paint(s.shown)
      moving = true
    }
    f.draw(pair ? [0, Math.PI] : [s.angle], TILT)
    const facingAway = Math.cos(s.target ?? s.angle) < 0
    setBack(facingAway)
    if (moving) s.frame = requestAnimationFrame(t => step.current(t))
    else s.last = 0
  }
  const wake = () => { live.current.frame ||= requestAnimationFrame(t => step.current(t)) }

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let made: Figure | null = null
    try { made = createFigure(el) } catch { /* no canvas at all: the flat outlines do */ }
    if (!made) return setFlat(true)
    figure.current = made
    const s = live.current
    s.shown = null
    const fit = new ResizeObserver(() => {
      const scale = Math.min(2, devicePixelRatio)
      el.width = Math.round(el.clientWidth * scale)
      el.height = Math.round(el.clientHeight * scale)
      cancelAnimationFrame(s.frame)
      step.current(performance.now())
    })
    fit.observe(el)
    const lost = () => setFlat(true)
    el.addEventListener('webglcontextlost', lost)
    return () => {
      fit.disconnect()
      el.removeEventListener('webglcontextlost', lost)
      cancelAnimationFrame(s.frame)
      s.frame = 0
      figure.current = null
      // Browsers keep only a few of these. Later, because React may be re-running this effect on the same canvas.
      setTimeout(() => { if (!el.isConnected) made.free() })
    }
  }, [])

  const goal = JSON.stringify(levels)
  useEffect(() => { live.current.goal = all(JSON.parse(goal) as Levels); if (figure.current) wake() }, [goal])

  const drag = useRef<{ x: number; at: number; time: number; moved: boolean } | null>(null)
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    Object.assign(live.current, { target: null, speed: 0 })
    drag.current = { x: e.clientX, at: e.clientX, time: e.timeStamp, moved: false }
  }
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.abs(e.clientX - d.x) < 6) return
    d.moved = true
    const by = (e.clientX - d.at) * .011
    live.current.angle += by
    live.current.speed = Math.max(-14, Math.min(14, (by / Math.max(8, e.timeStamp - d.time)) * 1000))
    d.at = e.clientX
    d.time = e.timeStamp
    figure.current?.draw([live.current.angle], TILT)
  }
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    // Held still before letting go: no throw.
    if (!d.moved || calm() || e.timeStamp - d.time > 80) live.current.speed = 0
    if (!d.moved && e.type === 'pointerup') {
      const box = e.currentTarget.getBoundingClientRect()
      const id = figure.current?.at(e.clientX - box.left, e.clientY - box.top, live.current.angle, TILT)
      const known = id === 'obliques' ? 'abs' : id === 'tibialis' ? 'calves' : id
      if (REGIONS.some(r => r.id === known)) onPick?.(known as RegionId)
    }
    wake()
  }

  const face = (away: boolean) => {
    const s = live.current
    const turn = Math.PI * 2
    const base = away ? Math.PI : 0
    s.target = base + Math.round((s.angle - base) / turn) * turn
    if (calm()) s.angle = s.target
    wake()
  }

  if (flat) return <Flat levels={all(levels)} label={label} />
  return (
    <div className={pair ? 'body-map is-pair' : 'body-map'}>
      {pair ? <canvas ref={canvas} role="img" aria-label={label} />
        : <canvas ref={canvas} role="img" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />}
      {!pair && (
        <div className="body-turn">
          <Button aria-pressed={!back} onClick={() => face(false)}>Front</Button>
          <Button aria-pressed={back} onClick={() => face(true)}>Back</Button>
        </div>
      )}
    </div>
  )
}

// Without WebGL: the same outlines, flat.
function Flat({ levels, label }: { levels: Levels; label: string }) {
  return (
    <svg className="body-flat" viewBox="0 0 1448 1448" role="img" aria-label={label}>
      {[body.front, body.back].map((side, i) => (
        <g key={i}>
          <path d={side.outline} fill="#1a1a1a" />
          {Object.entries(side.parts).map(([id, paths]) => (
            <path key={id} d={(paths as string[]).join(' ')} fill={`rgb(255 255 255 / ${.12 + .84 * (levels[id] ?? 0)})`} />
          ))}
        </g>
      ))}
    </svg>
  )
}
