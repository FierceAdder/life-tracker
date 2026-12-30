# The look

A greyscale aurora photo, clear glass panels on top, one font (Albert Sans). Use the parts and tokens below and new screens will match.

## Rules

1. **Greyscale.** The only colour is `--urgent`, only for overdue items and items due today or tomorrow. Say it in words too ("Due today"), and keep it inside a panel: on the bare photo it does not always have enough contrast.
2. **One blur layer.** Never put a `Panel` inside a `Panel`. Inside glass, use `--fill` for a tint, not another blur.
3. **44px targets.** Anything you can press is at least `var(--tap)` high and wide. `Button`, `.input` and `Row` already are.
4. **Sentence case**, plain words, `…` for an ellipsis.
5. **One `h1` per page.** `Panel` titles are `h2`.
6. **Deleting offers Undo** (see toasts). `variant="danger"` is an outline, not a red button.

## Tokens (`src/ui/tokens.css`)

| Token | Value | Use |
|---|---|---|
| `--ink` | white | main text, solid button, focus ring |
| `--mist` | white 80% | labels, navigation |
| `--dim` | white 66% | secondary text; the faintest allowed for text |
| `--hair` | white 14% | borders and dividers |
| `--fill`, `--fill-strong` | white 8%, 15% | tint on glass, hover, selected |
| `--night` | #08090b | page colour, text on white |
| `--glass`, `--glass-solid` | dark 42%, #16171a | panel surface and its solid form |
| `--urgent` | #ff8f66 | rule 1 |
| `--edge`, `--blur` | inset top highlight, 12px blur | what makes glass |
| `--r-panel`, `--r-ctl` | 1.6rem, .85rem | corners of panels, of controls |
| `--s1` `--s2` `--s3` `--s4` `--s5` `--s6` `--s7` | .25 .5 .75 1 1.5 2 3 rem | all gaps and padding |
| `--tap` | 2.75rem | minimum target size |
| `--rail`, `--page` | 13.5rem, 240rem | rail width, widest page (wider than any monitor, so pages gain columns instead of margins) |
| `--side` | 24rem | second column of a page, inside `.cols` |
| `--font` | Albert Sans | already on `body` |
| `--t-xs` `--t-s` `--t-m` `--t-l` `--t-xl` `--t-2xl` | .75, .875, 1, 1.19, 1.63, 2 to 2.75 rem | bar labels, secondary text, body, panel titles, big numbers, `h1` |
| `--focus` | 2px solid ink | focus ring, applied to everything with `:focus-visible` |
| `--ease` | cubic-bezier(.32, .72, 0, 1) | sheets and toasts |
| `--ease-out` | cubic-bezier(.23, 1, .32, 1) | things arriving, and answers to a press |
| `--ease-in-out` | cubic-bezier(.77, 0, .175, 1) | things moving from one place to another |

Helper classes: `.input` (also for a bare `select` or `textarea`), `.icon-btn` (icon-only button, needs `aria-label`), `.sr-only` (for screen readers only), `.cols` with `.cols-main` and `.cols-side` (two columns from 1160px, one below). From 1900px `.cols-side` is twice as wide and splits into two columns, unless it has only one child. Settings packs its panels into up to three columns, read down each one.

`main.tsx` imports `tokens.css` before the app on purpose. Loaded after, its general classes such as `.input` would win over a screen's own styles.

## Parts (`import { … } from '../ui'`)

```tsx
<Panel title="Exams" action={<Button>Add</Button>}>…</Panel>

<Button variant="solid">Save</Button>       {/* also quiet (default), danger */}

<Field label="Title" error={error} value={title} onChange={e => setTitle(e.target.value)} />

<Sheet open={open} onClose={() => setOpen(false)} title="Edit exam">…</Sheet>

const toast = useToast()
toast('Exam deleted', () => store.save('items', item))   // second argument adds Undo

<Row title="OS assignment" meta="Due today" urgent done={item.done} onToggle={toggle} onOpen={edit} />

<Icon name="calendar" />   {/* dashboard, calendar, add, more, close, settings, tracker, or a module id */}
```

How they behave:

- `Button` is a native button, so inside a form it submits unless you pass `type="button"`.
- `Field` passes every input prop through and links the error to the input.
- `Sheet` rises from the bottom on a phone and is centred from 900px. Its content exists only while open, so form state starts fresh. Focus moves in (to an `autoFocus` child if there is one) and returns to the opener. Escape, the close button or a press on the backdrop close it; guard `onClose` yourself if typed text must not be lost.
- Toasts last 4 seconds, 8 with Undo, and wait while hovered or focused. At most three show. They cannot be pressed while a sheet is open, so close the sheet first; show form errors inside the sheet.
- `Row` shows a checkbox only with `onToggle`, and the title is a button only with `onOpen`. Wrap rows in `li` if you want a list; dividers work either way.
- `useToast` needs `ToastProvider`, which `Shell` mounts. A test that renders a page on its own wraps it in `<ToastProvider>`.

- `Panel` with `opens` can be pressed anywhere: it follows the link in it that has `data-open`, normally `<OpenArrow to name />` in `action`. Controls inside keep working, and the keyboard uses the link.
- `<Stats list={[['Open', 3]]} />` shows big numbers with a word under each.

## Motion (`src/ui/motion.ts` and `tokens.css`)

Everything that moves says something: what was pressed, where a thing came from, what changed.

| What | How | Time |
|---|---|---|
| Buttons, cards | shrink a little while pressed; cards lift under a mouse | .14s, .2s |
| Glass | the edge nearest the pointer lights up (`useGlassLight`) | follows |
| A new page | grows out of the card that was pressed, or rises when a menu was used (`usePageEntrance`) | .3s, .2s |
| Ticking | the tick is drawn and a line goes through the words | .2s, .28s |
| A ticked row in a list of open things | stays struck through for half a second, then folds away | .76s in all |
| Sheet | rises and falls on a phone, fades on a laptop; on a phone its heading can be pulled down | .34s in, .24s out |
| Folds, bars, toasts | open, fill, leave | under .35s |

- Anything done with the keyboard does not animate the page, and Back is instant.
- With reduced motion, fades stay and movement goes.
- **Lists where ticking files a row away:** give the `ul` the class `open-list`, call `linger(id)` when ticking, and keep rows in `useLingering()` in the open list. Show the real `done`, so a failed save unticks the row at once.
- Animate only `transform`, `opacity` and `clip-path`. A folding row and `details` also animate their height.
- Never fade the parent of a panel: the blur of the glass switches off while it is see-through.

## Shell (`src/app/Shell.tsx`)

From 900px: a rail on the left with Dashboard, Calendar, switched-on modules, your trackers and Settings. Below that: a bottom bar with Dashboard, Calendar, Add and More. More opens a sheet with the rest. Switched-off modules and hidden trackers are not listed.

**Quick add contract.** `Shell` renders `<QuickAdd />` once, at the top of every page. The Add button does `window.dispatchEvent(new Event('quickadd:open'))`; `QuickAdd` listens for that and focuses or opens itself.

## Background and accessibility

`Scene` (mounted in `App`) draws `public/aurora.webp` under a 63% shade, which keeps `--dim` text at 4.5:1 or better on the brightest part. If you change the photo or the shade, check that again. Reduced transparency and higher contrast make surfaces solid; reduced motion removes movement. The photo's source is in `CREDITS.md`.

## Test

`npx vitest run src/ui`. jsdom has no modal dialogs, so `src/test/setup.ts` adds `showModal` and `close`.

## Forms and unsaved work

- A sheet with a form of its own fields takes `ask`: closing it by hand after typing asks "Discard your changes?". Editors that compare the form themselves (items, goals, routines, workout plan) do not need it.
- A page that holds something read but not saved calls `useUnsaved` (`src/modules/shared/useUnsaved.ts`). Links, reload and closing the tab then ask first. The browser's Back button is not caught.
- After a failed save every message stands under its own field and the first wrong field gets focus (`focusFirstInvalid`).
