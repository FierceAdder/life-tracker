# College

![The College page](../images/college.jpg)

## The College page (`/m/college`)

From top to bottom: what is due (unfinished assignments and coming exams, with or without a subject, soonest first, undated last; "Add assignment" and "Add exam" sit here), the classes of the next 7 days, the subjects of the current semester (other semesters are folded away), then timetable upload. Grades and marks are in the second column, or below on a narrow screen. With no subjects yet, it offers a timetable upload or "Add a subject".

## A subject (`/subject/:id`)

Name, semester and credits, next class, assignments (finished ones folded), exams with days left (past ones folded), marks, resource links, weekly classes and attendance.

- A subject can have a short code (up to 12 characters). Lists where space is tight show the code; screen readers still hear the full name.
- Renaming a subject renames the weekly classes that carry its old name.
- Pressing a class (in the week list or under Next class) offers "Cancel this class" or "Restore this class", and "Edit all classes". A cancelled class stays listed, struck through.
- Cancelling a class affects that date only. Cancelled dates before the next class stay listed so they can be restored.
- Deleting a subject asks first, names what goes with it, and cannot be undone.
- If deleting a subject fails, it comes back and a message says so.
- Deleting one item offers Undo, which also brings back its logs, unless its subject has been deleted since.
- Undo after marking done changes only "done", and does nothing if the item has been deleted.

## Editing any item

Every module uses the same editor, for new and existing items:

```tsx
const [editing, setEditing] = useState<Item | null>(null)

<Button onClick={() => setEditing(newItem({ module: 'events', kind: 'event', title: '' }))}>Add</Button>
{editing && <ItemEditor item={editing} onClose={() => setEditing(null)} />}
```

College assignments, exams, resources and classes have a Subject picker (this semester's subjects first). It is optional for assignments and exams and required for resources and classes. Moving an item keeps its id and logs. Other modules get the picker automatically for items with `module: 'college'`.

Keep the item in state so its id stays the same: the editor treats an id the store does not have as new. It opens its own sheet, shows the fields that fit the kind and leaves the other fields as they were. `ToastProvider` must be above it.

Rules: a title is required. Classes and habits need a weekday; classes also need a first day. A time needs a date (where the kind has one). End time must be after start unless there is a later end date. Last day and end date cannot be before the first. A link without `http` gets `https://`; anything but http and https is refused (`cleanUrl`). A new weekly class gets its subject's semester end as Last day (when that date is set and not past); change or clear it freely, and a cleared one repeats with no end. A half-typed date or time stops Save. A failed Save moves to the first field to fix. Closing with unsaved changes asks first. Items from Google Calendar open read-only.

## Files and tests

All in `src/modules/college/`: `Page.tsx`, `SubjectPage.tsx`, `ItemEditor.tsx`, `parts.tsx` (due rows, class sheet, subject form), `college.css`. Run `npx vitest run src/modules/college`.
