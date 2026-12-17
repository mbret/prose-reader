---
title: "Accessibility"
description: "What prose does for keyboard users, screen reader users and readers with low vision, what your app adds around it, and what is not supported yet."
---

The reader shows the book. Your app shows everything around it: the buttons, the menus, the table of contents and the settings. This page says what the reader does for accessibility, what your app has to add, and what the reader does not do yet.

## Keyboard

### Turning pages

In [controlled mode](/learn/page-turn-mode#controlled-mode), these keys turn the page by default:

| Keys | Page they turn to |
| --- | --- |
| ArrowLeft, ArrowRight | the page on that side of the screen, when pages turn horizontally |
| ArrowUp, ArrowDown | the page above or below, when pages turn vertically |
| Page Up, Page Down | the previous or the next page in the reading order |

- The arrow keys follow the screen, like the [spatial navigation](/learn/navigation#spatial-navigation) methods: in a right-to-left book, ArrowLeft goes forward. Page Down always goes forward.
- The page turns when the key goes down. A key held down turns one page.
- The keys work wherever the focus is, in your page or in the book. When a key turns the page, the reader prevents its default, so it does not also scroll the page.
- In [scrollable mode](/learn/page-turn-mode#scrollable-mode), the reader leaves every key to the browser.

The reader leaves a key to your app, and does not turn the page:

- when the focus is in an element that takes keyboard input: an `input`, a `textarea`, a `select`, or an editable element;
- when a handler that ran before the reader's prevented the default of the `keydown`, as a slider or a menu of your app does when it uses the key. The reader listens on the document, so a handler on an element of your app runs first;
- when Alt, Ctrl, Meta or Shift is held, as for Alt+ArrowLeft, which goes back in the browser's history.

The `pageTurnKeys` setting chooses the keys. It maps each key, by its `KeyboardEvent.key`, to `left`, `right`, `top`, `bottom`, `previous` or `next`, and replaces the default map. `{}` turns the keys off:

```typescript
const reader = createReader({
  manifest,
  // No arrow keys, and J and K as well as Page Down and Page Up.
  pageTurnKeys: {
    PageUp: "previous",
    PageDown: "next",
    j: "next",
    k: "previous",
  },
})

// While a dialog of your app is open
const pageTurnKeysBeforeDialog = reader.settings.values.pageTurnKeys
reader.settings.update({ pageTurnKeys: {} })

// Once it is closed
reader.settings.update({ pageTurnKeys: pageTurnKeysBeforeDialog })
```

### Shortcuts

A key pressed in the document of a spine item does not reach your page. [`reader.hotkeys.keyDown$`](/core-api/hotkeys) gives the key downs of your page and of each loaded spine item in one stream, so listen there for the shortcuts of your app:

```typescript
reader.hotkeys.keyDown$.subscribe((event) => {
  if (event.key === "t" && !event.repeat) openTableOfContents()
})
```

### Tab order

Tab goes only through what is on screen:

- An element of a book's document is in the tab order only while it is on screen. That covers links, form controls, frames, `audio` and `video` with controls, `summary`, editable elements, and every element with a `tabindex`. When the element leaves the screen, the reader gives it `tabindex="-1"`. When it comes back, the reader gives it the `tabindex` of the book again, or removes the attribute if the book gave none.
- The frame of each loaded spine item follows the same rule: it is in the tab order only while a part of it is on screen. A frame that only touches the edge of the screen, such as the one of the next spine item, is off screen.
- The rule covers the elements that are in the document when it loads. An element that a script of the book adds later keeps its place in the tab order.
- The links of an image map, `area` elements, stay in the tab order, also off screen. An `area` has no box of its own, so the reader cannot tell whether it is on screen.

Enter on the focused link follows it, like a click. A link to a place in the book goes there, and you handle the others, see [Handling links](/learn/links). The reader does not turn to the page of the element that has the focus.

### Focus ring

Some books remove the outline of the element that has the focus. The reader adds a focus ring in each document of the book, on `:focus-visible`. A rule of the book that is more specific, such as `a:focus { outline: none }`, still removes it. The body of a reflowable document shows no ring when it has the focus.

## Screen readers

Each spine item shows in its own frame, and the screen reader reads the document in it: its headings, lists, links, images with their `alt` text, and the `lang` of its text. The reader does not change that structure.

- A screen reader names each frame with the `<title>` of its document. The reader also gives that title to the frame as its `aria-label`, when the document has one. A frame is not a landmark: the landmarks are those of the book's documents and of your app.
- A page that the reader makes from an image, a JPEG, PNG, WebP or AVIF spine item such as the page of a comic, has the name of the image file as its title and as the `alt` of the image. The reader knows nothing else about what the image shows. To give a better text, set the `alt` in an [`item.onDocumentLoad` hook](/learn/hooks).
- A page that the reader makes from a plain text file has the name of the file as its title, and declares no language. A screen reader reads its text with the language of the user's settings, rather than with English.
- The placeholder page of a spine item that is not loaded is hidden from screen readers.

The reader has these limits today:

- A screen reader reads all the text of a loaded document, also the pages that are not on screen. The pages do not turn as it reads.
- It reads only the spine items that are loaded: the one on screen and those near it.

### What your app adds

- Put the reader in a landmark of your page, such as a `main` element, with a name: `<main aria-label="Book">`.
- Give each control a name. An icon button needs an `aria-label`. The buttons of [React Reader](/react-reader/introduction) have one.
- Give a way to move through the book with no gesture: buttons for the previous and the next page, and a table of contents whose entries go to their place with `reader.navigation.goToUrl()`.
- Say where the reader is after a turn, in a live region. In a reflowable book, `numberOfTotalPages` is exact only once every spine item has loaded, see [`reader.pagination`](/core-api/pagination#type-extrapaginationinfo):

```typescript
import { distinctUntilChanged, filter, map } from "rxjs"

// <div id="reader-status" role="status"></div>
const status = document.getElementById("reader-status")

reader.pagination.state$
  .pipe(
    filter(({ isSettled }) => isSettled),
    map(({ begin, numberOfTotalPages }) =>
      begin.absolutePageIndex === undefined
        ? ""
        : `Page ${begin.absolutePageIndex + 1} of ${numberOfTotalPages}`,
    ),
    distinctUntilChanged(),
  )
  .subscribe((text) => {
    if (status) status.textContent = text
  })
```

- Offer to read the book aloud with the [Narration](/enhancers/narration) enhancer. It speaks the text with the voices of the device, highlights the sentence being read, and turns the pages as it reads.

## Reading settings

### Text

Four settings change the text of reflowable documents. Pre-paginated documents, such as comic pages and PDF pages, keep the fonts of the publisher.

| Setting | Default | Value |
| --- | --- | --- |
| `fontScale` | `1` | a factor of the font size: `1.5` makes the text 50% larger |
| `lineHeight` | `"publisher"` | a number, such as `1.8`, or `"publisher"` for the book's own |
| `fontWeight` | `"publisher"` | `100` to `900`, by steps of `100`, or `"publisher"` |
| `fontJustification` | `"publisher"` | `"left"`, `"right"`, `"center"`, `"justify"`, or `"publisher"` |

```typescript
reader.settings.update({ fontScale: 1.5, lineHeight: 1.8 })
```

A change lays the book out again, and the reader stays at the [reading position](/learn/navigation#reading-position). `pageHorizontalMargin` and `pageVerticalMargin` set the space around the text, see [Page margins](/learn/style-and-css#page-margins). To zoom into a pre-paginated page, see [Zoom](/learn/zoom).

### Colors

The `theme` setting sets the colors of the reader: `bright`, `sepia`, `night` or `publisher`. Pre-paginated documents keep their own colors. See [Theme](/learn/style-and-css#theme).

### Motion

The reader does not read the `prefers-reduced-motion` preference of the system. Read it in your app, and turn the animations off:

```typescript
const reducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches

const reader = createReader({
  manifest,
  pageTurnAnimation: reducedMotion ? "none" : "slide",
  layoutLayerTransition: !reducedMotion,
})
```

- `pageTurnAnimation: "none"` shows the new page at once, see [Animation](/learn/page-turn-mode#animation).
- `layoutLayerTransition: false` shows a spine item at once when it is ready. By default, it fades in over 800 ms.

## Not supported yet

- EPUB Media Overlays. The Narration enhancer speaks the text with a voice. It has no source that plays the recorded narration of a book.
- The accessibility metadata of an EPUB package, such as `schema:accessMode`, `schema:accessibilityFeature`, `schema:accessibilityHazard` and `schema:accessibilitySummary`. prose does not read it.
- The preferences of the system, such as `prefers-reduced-motion`, `prefers-contrast` and `forced-colors`. The reader reads none of them. Your app can read them and change the settings.
