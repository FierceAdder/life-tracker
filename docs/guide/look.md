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
| `--rail`, `--page` | 13.5rem, 75rem | rail width, widest page |
| `--column` | 48rem | width of every module and tracker page |
| `--font` | Albert Sans | already on `body` |
| `--t-xs` `--t-s` `--t-m` `--t-l` `--t-xl` `--t-2xl` | .75, .875, 1, 1.19, 1.63, 2 to 2.75 rem | bar labels, secondary text, body, panel titles, big numbers, `h1` |
| `--focus` | 2px solid ink | focus ring, applied to everything with `:focus-visible` |
| `--ease` | cubic-bezier(.32, .72, 0, 1) | movement |

Helper classes: `.input` (also for a bare `select` or `textarea`), `.icon-btn` (icon-only button, needs `aria-label`), `.sr-only` (for screen readers only).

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

## Shell (`src/app/Shell.tsx`)

From 900px: a rail on the left with Dashboard, Calendar, switched-on modules, your trackers and Settings. Below that: a bottom bar with Dashboard, Calendar, Add and More. More opens a sheet with the rest. Switched-off modules and hidden trackers are not listed.

**Quick add contract.** `Shell` renders `<QuickAdd />` once, at the top of every page. The Add button does `window.dispatchEvent(new Event('quickadd:open'))`; `QuickAdd` listens for that and focuses or opens itself.

## Background and accessibility

`Scene` (mounted in `App`) draws `public/aurora.webp` under a 63% shade, which keeps `--dim` text at 4.5:1 or better on the brightest part. If you change the photo or the shade, check that again. Reduced transparency and higher contrast make surfaces solid; reduced motion removes movement. The photo's source is in `CREDITS.md`.

## Test

`npx vitest run src/ui`. jsdom has no modal dialogs, so `src/test/setup.ts` adds `showModal` and `close`.
