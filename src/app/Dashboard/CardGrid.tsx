import { useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { GridLayout, useContainerWidth } from 'react-grid-layout'
import { useStore } from '../../data/StoreContext'
import type { Profile } from '../../data/types'
import { MODULES } from '../../modules/registry'
import TrackerCard from '../../modules/tracker/Card'
import { Button, OpenArrow, Panel, useToast } from '../../ui'
import { COLS, MIN_H, MIN_W, mergeLayout, nudge, resolveLayout, type Layout } from './layout'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'

// The same width at which tokens.css swaps the bottom bar for the rail.
const WIDE = '(min-width: 900px)'
const watch = (changed: () => void) => {
  const query = window.matchMedia?.(WIDE)
  query?.addEventListener('change', changed)
  return () => query?.removeEventListener('change', changed)
}
const useWide = () => useSyncExternalStore(watch, () => window.matchMedia?.(WIDE).matches ?? false)

type Card = { id: string; name: string; to: string; body: ReactNode }
// `base` is what was saved when editing began, or null after Reset.
type Draft = { base: Profile['layout']; cards: Layout }

export default function CardGrid() {
  const store = useStore()
  const { profile, areas } = store.data
  const toast = useToast()
  const wide = useWide()
  const { width, containerRef, mounted } = useContainerWidth()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [said, setSaid] = useState('')
  const refocus = useRef<HTMLElement | null>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const wasEditing = useRef(false)

  const cards: Card[] = [
    ...MODULES.filter(m => profile.modules.includes(m.id))
      .map(m => ({ id: m.id, name: m.name, to: `/m/${m.id}`, body: <m.Card /> })),
    ...areas.filter(a => a.module === 'tracker' && !a.hidden)
      .map(a => ({ id: `tracker:${a.id}`, name: a.name, to: `/tracker/${a.id}`, body: <TrackerCard areaId={a.id} /> })),
  ]
  const ids = cards.map(c => c.id)
  const row = width >= 1600 ? 4 : 3 // a monitor fits four cards in a row
  const view = resolveLayout(draft ? draft.cards : profile.layout, ids, row)
  const editing = draft !== null
  const byId = new Map(cards.map(c => [c.id, c]))

  // Reordering moves DOM nodes, and switching edit mode replaces the buttons: both would drop focus.
  useLayoutEffect(() => {
    if (wasEditing.current !== editing) {
      wasEditing.current = editing
      refocus.current = toolbar.current?.querySelector<HTMLElement>('.btn-solid') ?? toolbar.current?.querySelector('button') ?? null
    }
    refocus.current?.focus()
    refocus.current = null
  })

  const change = (next: Partial<Layout>) => setDraft(d => d && { ...d, cards: { ...view, ...next } })

  const start = () => {
    setSaid('')
    setDraft({ base: profile.layout, cards: resolveLayout(profile.layout, ids, row) })
  }
  const reset = () => {
    setDraft({ base: null, cards: resolveLayout(null, ids, row) })
    setSaid('Default layout restored')
  }
  const done = async () => {
    setSaving(true)
    try {
      // Only the side that was arranged here; the other stays as it is now, not as it was when editing began.
      const side = wide ? 'laptop' : 'phone'
      const current = profile.layout ?? resolveLayout(null, ids, row)
      await store.saveProfile({ layout: { ...current, [side]: mergeLayout(draft!.base, view)[side] } })
      setDraft(null)
      setSaid('Layout saved')
    } catch {
      toast('Could not save the layout. Try again.')
    }
    setSaving(false)
  }

  const keys = (card: Card) => (e: KeyboardEvent) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const next = nudge(view.laptop, card.id, e.key, e.shiftKey)
    const direction = e.key.slice(5).toLowerCase()
    if (!next) return setSaid(`${card.name} cannot ${e.shiftKey ? 'be resized' : 'move'} further ${direction}`)
    change({ laptop: next })
    const at = next.find(c => c.i === card.id)!
    setSaid(e.shiftKey
      ? `${card.name} is now ${at.w} columns wide and ${at.h} rows tall`
      : `${card.name} moved to column ${at.x + 1}, row ${at.y + 1}`)
  }

  const shift = (card: Card, by: number, button: HTMLElement) => {
    const phone = [...view.phone]
    const from = phone.findIndex(c => c.i === card.id)
    const to = from + by
    if (to < 0 || to >= phone.length) return
    ;[phone[from], phone[to]] = [phone[to], phone[from]]
    refocus.current = button
    change({ phone })
    setSaid(`${card.name} moved to place ${to + 1} of ${phone.length}`)
  }
  const resize = (card: Card, size: 'small' | 'large') => {
    change({ phone: view.phone.map(c => (c.i === card.id ? { ...c, size } : c)) })
    setSaid(`${card.name} is now ${size}`)
  }

  const panel = (card: Card, controls: ReactNode) => (
    <Panel title={card.name} opens={!editing} action={editing ? controls : <OpenArrow to={card.to} name={card.name} />}>
      {/* inert while editing, so arranging cards cannot tick or open anything */}
      <div className="dash-card-body" inert={editing}>{card.body}</div>
    </Panel>
  )

  // Children follow the saved order, so tabbing matches the screen and stays put while editing.
  const ordered = resolveLayout(profile.layout, ids, row).laptop.sort((a, b) => a.y - b.y || a.x - b.x)

  return (
    <div className={editing ? 'dash-cards is-editing' : 'dash-cards'}>
      <p className="sr-only" aria-live="polite">{said}</p>
      <div ref={containerRef}>
        {wide && mounted && (
          <GridLayout
            className="dash-grid"
            width={width}
            layout={view.laptop.map(c => ({ ...c, minW: MIN_W, minH: MIN_H }))}
            gridConfig={{ cols: COLS, rowHeight: 48, margin: [16, 16], containerPadding: [0, 0] }}
            dragConfig={{ enabled: editing, handle: '.dash-handle' }}
            resizeConfig={{ enabled: editing }}
            onLayoutChange={next => editing && change({ laptop: next.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })) })}
          >
            {ordered.map(({ i }) => {
              const card = byId.get(i)!
              return (
                <div key={i}>
                  {panel(card, (
                    <button type="button" className="icon-btn dash-handle" aria-label={`Move or resize ${card.name}`}
                      aria-describedby="dash-hint" onKeyDown={keys(card)}>
                      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                      </svg>
                    </button>
                  ))}
                </div>
              )
            })}
          </GridLayout>
        )}
        {!wide && (
          <ul className="dash-stack">
            {view.phone.map(({ i, size }, n) => {
              const card = byId.get(i)!
              return (
                <li key={i} className={`dash-size-${size}`}>
                  {panel(card, (
                    <div className="dash-moves">
                      <Button aria-label={`Move ${card.name} up`} aria-disabled={n === 0} onClick={e => shift(card, -1, e.currentTarget)}>Up</Button>
                      <Button aria-label={`Move ${card.name} down`} aria-disabled={n === view.phone.length - 1} onClick={e => shift(card, 1, e.currentTarget)}>Down</Button>
                      <Button aria-label={`Make ${card.name} ${size === 'small' ? 'large' : 'small'}`} onClick={() => resize(card, size === 'small' ? 'large' : 'small')}>
                        {size === 'small' ? 'Large' : 'Small'}
                      </Button>
                    </div>
                  ))}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {/* After the cards; while arranging it sticks to the bottom of the screen, so Done is always in reach. */}
      {cards.length > 0 && (
        <div className="dash-toolbar" ref={toolbar}>
          {editing ? (
            <>
              <p id="dash-hint">{wide
                ? 'Drag a card by its handle, or focus a handle and use the arrow keys. Shift and arrow keys resize.'
                : 'Move cards up or down, or make them smaller.'}</p>
              <Button onClick={reset}>Reset</Button>
              <Button onClick={() => { setDraft(null); setSaid('Changes discarded') }}>Cancel</Button>
              <Button variant="solid" onClick={() => void done()} disabled={saving}>Done</Button>
            </>
          ) : <Button onClick={start}>Edit layout</Button>}
        </div>
      )}
    </div>
  )
}
