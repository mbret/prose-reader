---
title: "reader.book.spine"
description: "The reader.book.spine reference: its element, the bounding box of its spine items, and which spine items the pages describe as the latest layout requested lays them out."
sidebar:
  label: ".book.spine"
---

The reference for `reader.book.spine`, the spine items laid out one after the other.

## State

### `.value` { #value }

```typescript
{
  element: HTMLElement | undefined
  firstItemIndexAwaitingLayout: number | undefined
}
```

The spine's state, read synchronously.

| Field | Meaning |
| --- | --- |
| `element` | The element holding the spine items, created when the reader is mounted. `undefined` until then |
| `firstItemIndexAwaitingLayout` | The index of the first spine item the pages may no longer describe as the latest layout requested lays it out, see [Layout](#layout). `undefined` while the pages describe every item |

### `.state$` { #stateusd }

```typescript
Observable<typeof reader.book.spine.value>
```

The state as soon as you subscribe, then each time it changes. See
[Reactive state](/core-api/introduction#reactive-state).

### `.watch()` { #watch }

```typescript
type SpineState = typeof reader.book.spine.value

watch<K extends keyof SpineState>(key: K): Observable<SpineState[K]>
watch<K extends keyof SpineState>(keys: K[]): Observable<Pick<SpineState, K>>
```

See [Reactive state](/core-api/introduction#reactive-state).

## Layout

A spine item's place depends only on the items before it. A layout started by
an item's load lays that item out again. It lays out the ones after it again
only if that item's size changes and moves them, and it leaves the ones before
it as they are. A pre-paginated item keeps its size when it loads, so its load
lays out that item alone. The spine tracks the layout from the first item it
can change: its state's `firstItemIndexAwaitingLayout`. The items after that one
can change too, and the ones before it cannot.

It moves the moment a layout is requested, before anything is done for it:

- to `0` for `reader.layout()`, and what calls it, such as a resize or a
  setting that moves the pages;
- to a spine item's index when that item finishes loading, fails to load or
  finishes unloading.

A request never moves it past an earlier item still waiting. It turns
`undefined` once the pages of the latest request are published: the spine
updates its state before the pages reach anything else. A newer request
cancels everything still running for older ones, so the pages published then
are the ones it asked for. It is `0` until the first pages are published.
A layout that fails outside the layout of its items, through a bug of the
reader, publishes no pages, and the reader
[reports its error](/learn/error-handling#errors-the-reader-recovers-from):
`firstItemIndexAwaitingLayout` stays a number until a later request publishes
its pages. The reader requests none on its own: until a resize, a setting or
`reader.layout()` requests one, it loads no new item.

A layout runs only while the viewport has a size, see
[`reader.viewport.isSized$`](/core-api/viewport#issizedusd). A request made
while its container is hidden waits, and so does `firstItemIndexAwaitingLayout`,
until the container is shown again.

A layout that only the loads of spine items ask for also waits for a free
viewport, see [`reader.viewportState$`](/core-api/viewport#viewportstateusd):
it starts once the viewport has stayed free for 50 ms. It can move the spine
items after the ones that loaded, so it does not start while a page turns,
while the user scrolls or while a `lock()` is held.

Once it has started, it does not stop when the viewport becomes busy. Some
spine items may already have moved, so the layout that completes it does not
wait for a free viewport either: one that replaces it, one that follows its
failure, or the same layout when it starts again.

A layout of the reader does not wait for a free viewport. `reader.layout()`, a
resize or a setting requests it, and it also lays out for the spine items that
loaded.

Read it before you use where a page is, with `.isLayoutCurrent()` or
`.isLayoutCurrentFor()`: while it is a number, the pages of that item and of the
ones after it describe the layout before the request. A spine item's place in
the spine does not wait for them: it is replaced once the items are laid out.
Neither does a spine item's `isDirty`: a layout clears it as soon as it lays
that item out, long before the pages are computed again. The layout that a load
asks for marks dirty the spine item whose load ended. Any other spine item is
dirty only from the moment a layout reaches it, `reader.layout()` included. For the latest
navigation with whether it holds on this layout, read
[`reader.navigation.navigationAgainstCurrentLayout$`](/core-api/navigation#navigationagainstcurrentlayoutusd).

Three streams follow a layout after its request:

| Stream | Emits |
| --- | --- |
| `.itemsLayoutStart$` | as the layout starts to lay the spine items out |
| `.itemsLayout$` | once the spine items are laid out |
| `.layout$` | once the pages are published |

### `.itemsLayoutStart$` { #itemslayoutstartusd }

```typescript
Observable<LayoutInputs>
```

Emits the [inputs](#layoutinputs) of a layout as it starts to lay the spine
items out, before it moves the first one. A layout waits 50 ms after its request, unless it is asked for with
`reader.layout({ immediate: true })`, so this comes after the request, and
after any request that replaced it. A layout that only the loads of spine items
ask for also waits for a free viewport, see [Layout](#layout).

From here until `.itemsLayout$`, the layout lays out again, one after the
other, the spine items it changes or moves, and the place the spine gives for
each one is still the place from before the layout. Read here what you need from before a layout, such as
what a book that scrolls shows.

It can emit twice with no `.itemsLayout$` in between. A layout stops and starts
again when the reader's container is hidden and shown during it. A newer
request also replaces a layout that had started, and its own then starts. In
both cases, some spine items are already where the first start moved them.

### `.itemsLayout$` { #itemslayoutusd }

```typescript
Observable<LayoutInputs>
```

Emits the inputs of a layout once it has laid the spine items out. Their sizes and places in
the spine are the new ones, and so are `.boundingBox` and `.layoutInputs`. Their pages are not
published yet, so `firstItemIndexAwaitingLayout` is still a number.

### `.layout$` { #layoutusd }

```typescript
Observable<{ pages: PageEntry[]; layoutInputs: LayoutInputs }>
```

Emits the pages of a layout once they are published, with the inputs of that
layout. `reader.book.spine.pages.value` holds the last ones. The spine's state is
already up to date: `firstItemIndexAwaitingLayout` is `undefined`, unless a
newer layout is requested.

### `.isLayoutCurrent()` { #islayoutcurrent }

```typescript
() => boolean
```

Whether the pages describe every spine item as the latest layout requested
lays it out: no item awaits it. It reads the current state.

### `.isLayoutCurrentFor()` { #islayoutcurrentfor }

```typescript
(spineItem: SpineItem | number) => boolean
```

Whether the pages describe a spine item, given as a `SpineItem` or by its
index, as the latest layout requested lays it out: whether it comes before the
state's `firstItemIndexAwaitingLayout`. Its place, its pages and what a position
shows of it are then the ones the reader shows, even while a layout of the
items after it is pending. It reads the current state.

### `Spine.isLayoutCurrent()` and `Spine.isLayoutCurrentFor()` { #for-a-given-state }

```typescript
import { Spine } from "@prose-reader/core"

Spine.isLayoutCurrent(state: Pick<SpineState, "firstItemIndexAwaitingLayout">): boolean
Spine.isLayoutCurrentFor(
  state: Pick<SpineState, "firstItemIndexAwaitingLayout">,
  spineItem: SpineItem | number,
): boolean
```

The same answers, for a state you hold rather than the current one, such as
the one a subscriber receives: its answer then matches that state, even if the
state moves on while it is being reported.

```typescript
reader.book.spine
  .pipe(map(Spine.isLayoutCurrent), distinctUntilChanged())
  .subscribe((isLayoutCurrent) => {
    // true once the pages describe every item again
  })
```

### `.boundingBox` { #boundingbox }

```typescript
SpineBoundingBox | undefined // { left, right, top, bottom, width, height, x, y }
```

The smallest box that holds every spine item, in the coordinates the spine
places its items in, from the top-left corner of the first screen. When pages
turn horizontally, a book read right to left places the items after the first
screen on its left, at a negative `left`. A navigation stays within this box
wherever the box is larger than the viewport: one to a position past an edge
stops at that edge.

It holds the places of the last layout that laid the items out. A layout in
progress replaces it at `.itemsLayout$`. It is `undefined` until a layout has
laid out a spine item.

### `.layoutInputs` { #layoutinputs }

```typescript
LayoutInputs // { viewportSize, isSpread, pageSize, settings }
```

What the last layout laid the spine items out for: the size of the viewport,
whether it shows a spread, the size of a page and the settings. Read it with
the places of the spine items. `reader.viewport` gives the size of the element
now, and the settings already hold the values of a layout in progress. A
layout replaces it at `.itemsLayout$`. Before the first layout, the sizes are 1
by 1, with no spread.

A layout of the reader creates a new object, and the layouts that loads ask
for reuse it. Once a layout completes, the `layoutInputs` of each spine item is
this same object. To keep a value for each layout, use the object as the key of
a `WeakMap`.

```typescript
const { isSpread, pageSize } = reader.book.spine.layoutInputs
```

### `.wouldSpreadAt()` { #wouldspreadat }

```typescript
(size: { width: number; height: number }) => boolean
```

Whether a viewport of this size would show two pages side by side, for this
book and the current `spreadMode` setting. It is the rule each layout of the
reader applies to the size it measures, so it tells what a rotation or a
resize would show before it happens. The guide's
[Spread mode](/learn/viewport#spread-mode) uses it to anticipate a rotation.

### `.hasNewViewportSizeSinceLayout()` { #hasnewviewportsizesincelayout }

```typescript
() => boolean
```

Whether the viewport has a size, and not the one that the latest layout of the
reader measured, so that laying out again would change anything. That layout
can still be running. With `layoutAutoResize: "container"`, the reader lays out
for a resize of its container only when this is `true`: a container hidden,
then shown again at the size it had, needs no layout.
