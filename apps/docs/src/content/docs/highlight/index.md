---
title: "Highlight"
description: "Paint a range of a book with @prose-reader/highlight: give paintHighlight a parsed CFI and a color, and it draws boxes over each line of the range, again after each layout and each time the document loads, until you unsubscribe."
sidebar:
  label: "About"
---

`@prose-reader/highlight` paints a range of a book: one box over each line of
its text. It draws the boxes when the document of the range loads, draws them
again after each layout, and removes them when the document unloads. You give
it a range and a color, and it does the rest for as long as you subscribe.

The [annotations enhancer](/enhancers/annotations) paints its highlights with
it. The [narration enhancer](/enhancers/narration#the-active-unit-on-the-page)
paints the sentence that it reads aloud with it. Use it yourself to paint any
other range, such as the result of a search.

It paints with elements over the document, so it works in every browser. It
does not change the document of the book.

## Installation

<!-- npm-readme: @prose-reader/highlight install -->
```bash
npm install @prose-reader/highlight @prose-reader/core rxjs
```

`@prose-reader/core` and `rxjs` are peer dependencies: the package paints in
the reader that your app creates. It is not an enhancer: call it with any
reader.

## Painting a range

`paintHighlight(reader, highlight$)` paints the latest highlight of
`highlight$` while you subscribe to the observable it returns:

<!-- npm-readme: @prose-reader/highlight usage -->
```typescript
import { paintHighlight } from "@prose-reader/highlight"
import { of } from "rxjs"

const parsedCfi = reader.cfi.parseCfi(cfi)

if (parsedCfi) {
  const subscription = paintHighlight(
    reader,
    of({ parsedCfi, color: "rgb(255 213 0)" }),
  ).subscribe()

  // Later, to remove the highlight:
  subscription.unsubscribe()
}
```

A highlight is an object of three fields:

| Field        | Type             | Meaning                                                                                                                                                                                                       |
| ------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parsedCfi`  | `ProseParsedCfi` | The range, as [`reader.cfi.parseCfi()`](/core-api/cfi#parsecfi) gives it. The highlight is in the spine item that the CFI names.                                                                               |
| `color`      | `string`         | The color of the boxes, as a CSS color. The boxes paint it at 40% opacity, so the text shows through.                                                                                                          |
| `isTappable` | `boolean`        | Optional, `false` by default. When `true`, the boxes take the pointer events, with a pointer cursor. When `false`, a tap goes through the boxes: a link under the highlight works, and a selection can start there. |

It takes a parsed CFI and not a `Range`: a `Range` is lost when its document
unloads, and a parsed CFI resolves again each time the document loads.

## When it draws

The highlight follows its spine item. You do not need to call anything when
the reader loads, lays out or unloads a document:

- It draws the boxes once the document of the spine item is loaded and laid
  out, and again each time the document loads.
- It measures and draws the boxes again after each layout of the spine item,
  and when the CFI changes. It draws nothing else again: each other highlight
  keeps its boxes.
- A new `color` or `isTappable` alone changes the style of the boxes it has,
  and draws nothing.
- It removes the highlight when the document unloads, when you unsubscribe,
  and when the reader is destroyed. The observable then completes.

When the document is already laid out, it draws in the call to `subscribe`.
`highlight$` can complete: the latest highlight stays painted.

To change a highlight that changes often, such as one that follows the
selection of the reader, emit each change on `highlight$`. The highlight keeps
its elements and draws its boxes again.

## What a highlight covers

A highlight covers each line of the text of the range, from the first
character of the range on that line to its last. It does not cover the blank
space beside a line. It covers the box of each `img`, `svg`, `math`, `video`,
`audio`, `canvas`, `iframe`, `object` or `embed` element that the range covers
whole, even one that holds text. It follows the writing mode of the document,
vertical included.

A CFI that is not a range, such as the CFI of a page, has no box.

## Adding to a highlight

You change the look of a highlight in code, on its elements. The observable
emits them after each draw:

- `container`: the element of the highlight. It is in the element of the spine
  item, over its document, and takes no pointer event. It stays the same until
  the document unloads.
- `boxes`: one element per box, in the order of the text. The background of a
  box paints the color, from edge to edge. A border or a child that you add
  shows over the color, as it is, and a border does not change the size of the
  box. Each draw makes new boxes.

Mark these elements to add your own look, or to find the highlight later. Mark
them again each time the observable emits: a draw after a layout replaces the
boxes, and your marks with them. The annotations enhancer adds a border to each
box, and a note icon to the first one:

```typescript
paintHighlight(reader, highlight$).pipe(
  tap(({ container, boxes }) => {
    container.dataset.myHighlight = id

    for (const box of boxes) {
      box.style.border = "3px dashed red"
    }
  }),
)
```

Use `setPropertyIfChanged` and `setStylePropertyIfChanged` of
`@prose-reader/core` to write a mark only when it changes: a mark that you set
again on the same container then costs nothing.

The highlight places its container over the document after each layout. It
gives the container the inline style of the element of the document, with a
`position` when that style has none, and sets its `opacity` and its
`pointer-events`. These properties belong to the
highlight. Any other property or attribute that you set on the container
stays. To choose which highlight is on top where two overlap, set `z-index` on
their containers.

When the highlight takes the pointer events, a tap on a box reaches its
container too. Listen to `click` on the container to know when the user taps
the highlight.
