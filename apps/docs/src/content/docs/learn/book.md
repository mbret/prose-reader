---
title: "Book"
description: "What reader.book says about the book the reader shows, such as its manifest, its reading direction, whether a spread is allowed, its spine and its items, its CFIs, and the state in reader.context."
sidebar:
  label: "Book"
---

## Loading the book

A reader is created without a book. `reader.load()` gives it the book to show: its manifest, and how its resources are fetched.

```typescript
const reader = createReader({})

reader.load({ manifest, getResource })
```

A second `load()` replaces the book: the reader destroys what it built for the book it showed, and fetches none of its resources again. The reader never closes a book: whoever opened it closes it, once the reader shows another book or is destroyed. The reader can be mounted before or after the load. The second argument takes the `target` to open the book at, see [Opening the book somewhere](/learn/navigation#opening-the-book-somewhere).

An enhancer can take more with the book: the [PDF enhancer](/enhancers/pdf) reads `getArchiveForItem` on it, and the [Annotations enhancer](/enhancers/annotations#showing-highlights) takes `annotations$` in the second argument.

## What the reader knows about the book

`reader.book` holds what the reader knows about the book it shows, and is `undefined` until `load()`. Each value below except `hasVerticalWriting$` comes from the manifest and stays the same for as long as the reader shows the book.

```typescript
reader.book.manifest // the manifest given to load()
reader.book.isRTL // the manifest's readingDirection is `rtl`
reader.book.isFullyPrePaginated // every spine item is pre-paginated, as in a comic or a manga
reader.book.isSpreadAllowed // false for a `none` spread or a `scrolled-continuous` flow
```

When `isSpreadAllowed` is false, the `spreadMode` setting changes nothing for the book. Whether two pages show side by side now is not part of the book: the viewport decides it with its size, within what `isSpreadAllowed` permits. See [Spread mode](/learn/viewport#spread-mode).

`hasVerticalWriting$` tells whether the document the reader loaded last is written vertically. It emits `undefined` until a document loads, then each new value:

```typescript
reader.book.hasVerticalWriting$.subscribe((hasVerticalWriting) => {
  console.log(hasVerticalWriting)
})
```

`reader.book.spineItemsManager` holds the spine items of the book, one for each item of the manifest's spine. `items` lists them in spine order, and `get()` gives one by its index or its id:

```typescript
const firstSpineItem = reader.book?.spineItemsManager.get(0)
```

`reader.book.spine` lays those items out one after the other. See [reader.book.spine](/core-api/spine).

`reader.book.navigator` holds the internals of the navigation through the book, such as its navigation modes, for an enhancer that needs them. To navigate, use [`reader.navigation`](/core-api/navigation).

`reader.book.cfi` parses, generates and resolves the CFIs of the book. See [reader.book.cfi](/core-api/cfi).

## Following the book

`reader.book$` gives the book to a subscriber once it is loaded, at once if it already is, then each book loaded after it, and completes when the reader is destroyed. Code that runs at a given time, such as a command, reads `reader.book` then instead. An enhancer that watches the parts of the book, such as its spine items, reads them from the book it receives, so that its subscriptions end with that book:

```typescript
reader.book$
  .pipe(switchMap((book) => book.spine.spineItemsObserver.itemStateChange$))
  .subscribe(({ item, isReady }) => {
    console.log(item.item.id, isReady)
  })
```

## Reader context

`reader.context` holds the state of the reader itself, apart from its book:

```typescript
type ContextState = {
  /**
   * The container the reader is mounted into. Undefined until `mount()`.
   */
  rootElement?: HTMLElement
}
```

Read it with `reader.context.value`, or follow a field with `reader.context.watch(key)`, which emits the current value as soon as you subscribe and again whenever it changes.
