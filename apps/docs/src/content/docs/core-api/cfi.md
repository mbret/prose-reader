---
title: "reader.book.cfi"
description: "Work with CFIs, the strings that point to a place in a book: find the spine item and the text a CFI points to, and make the CFI of a selection, a node or a page."
sidebar:
  label: ".book.cfi"
---

A [CFI](https://idpf.org/epub/linking/cfi/) is a string that points to a place
in a book, such as `epubcfi(/6/4!/4/2/1:12)`. It names a spine item, such as a
chapter or the page of a comic, and it can also name a place in that item, down
to a character. A CFI stays the same when the font or the screen size changes,
so it is the value to store for a reading position, a bookmark or a highlight.

## Do you need it?

Most apps do not call `reader.book.cfi`. The reader gives you the CFIs to
store, and takes them back:

| To | Use |
| --- | --- |
| Save where the user is, and open the book there later | [`reader.navigation.readingPosition$`](/core-api/navigation#readingpositionusd), then the [`cfi` target](/learn/navigation#opening-the-book-somewhere) of `reader.load()` |
| Go to a stored CFI | [`reader.navigation.goToCfi()`](/core-api/navigation#gotocfi) |
| Highlight a selection, or bookmark a page | The [annotations enhancer](/enhancers/annotations), which makes the CFI |
| Paint a range that is not an annotation, such as the sentence read aloud | [`@prose-reader/highlight`](/highlight), which takes a parsed CFI |
| Know where the page on screen starts | `begin.cfi` of [`reader.pagination`](/core-api/pagination) |

Use `reader.book.cfi` when you look into a CFI yourself, or make one from the
content of the book. An enhancer does that more often than an app.

## Find the spine item of a CFI

```typescript
const parsedCfi = reader.book.cfi.parseCfi(bookmark.cfi)
const spineItem = reader.book.spineItemsManager.get(parsedCfi?.itemIndex)

if (!spineItem) {
  // The string is not a CFI, or the book has no such spine item, such as
  // for a bookmark made in another edition of the book.
}
```

Use it to sort bookmarks by chapter, or to find the ones that point to nothing
in this book.

## Find the text a CFI points to

```typescript
const { node, offset, range } = reader.book.cfi.resolveCfi(
  reader.book.cfi.parseCfi(highlight.cfi),
)
```

It gives the node of the spine item's document that the CFI points to, and a
`Range` when the CFI is a range, such as the CFI of a highlight. The spine item
must be loaded: until it is, `node` is `null`.

A CFI can also point to a place inside an image or a video, as the CFI of a page
of a webtoon does. `spatial` is then that place, in percent of the width and
the height of the image: `[0, 40]` is at its left edge, 40% down.

## Make a CFI

Each method takes the spine item's entry in the manifest, `spineItem.item`:

```typescript
const spineItem = reader.book.spineItemsManager.get(itemIndex)

// A range of the spine item's document, such as a selection.
const cfi = reader.book.cfi.generateCfiFromRange(range, spineItem.item)
```

| Method | The CFI of |
| --- | --- |
| `generateCfiFromRange(range, item)` | A range of the document. The CFI is a range |
| `generateCfiForSpineItemPage({ spineItem: item, pageNode: { node, offset, spatial } })` | A node of the document, with a character in it when you give `offset`, or a place in an image or a video when you give `spatial` |
| `generateCfiForPage(item, page)` | A page of the spine: its first visible node, or the start of the spine item when the page has none |
| `generateRootCfi(item)` | The start of the spine item |

[Selection](/learn/selection) shows how to get the range of what the user
selected.

## Reference

### `.parseCfi()` { #parsecfi }

```typescript
parseCfi(cfi: string): ProseParsedCfi | undefined

type ProseParsedCfi = {
  itemIndex: number
  isCfiRange: boolean
  isRootCfi: boolean
  parsed: ParsedCfi
}
```

It returns `undefined` when the string is not a CFI. The other methods take
what it returns, not the string. Each call runs the
[`cfi.beforeResolve` hooks](#hooks), so when you use a CFI more than once, parse
it once and keep the result.

| Field | Meaning |
| --- | --- |
| `itemIndex` | The index of the spine item the CFI points to |
| `isCfiRange` | Whether the CFI is a range, such as the CFI of a highlight |
| `isRootCfi` | Whether the CFI points to the spine item only, which means its start |
| `parsed` | The parts of the CFI, as [`@prose-reader/cfi`](/cfi) parses them |

### `.resolveCfi()` { #resolvecfi }

```typescript
resolveCfi(parsedCfi: ProseParsedCfi | undefined): {
  node: Node | null
  offset?: number
  spatial?: [x: number, y: number]
  range?: Range | null
  spineItem?: SpineItem
}
```

- `range` is set when the CFI is a range.
- `spatial` is set when the CFI points to a place inside an image or a video.
- `node` is `null` while the spine item is not loaded, and when the CFI points
  to nothing in its document.
- `spineItem` is `undefined` when the book has no such spine item, and for
  `undefined`.

### Making a CFI

```typescript
type Item = Manifest["spineItems"][number]

generateCfiFromRange(range: Range, item: Item): string

generateCfiForSpineItemPage(params: {
  spineItem: Item
  pageNode: { node: Node; offset?: number; spatial?: [x: number, y: number] }
}): string

generateCfiForPage(item: Item, page: PageEntry): string

generateRootCfi(item: Item): string
```

A `PageEntry` is an entry of `reader.book.spine.pages.value.pages`. A node outside
the root element of its document, such as the document itself, gets the CFI of
the start of the spine item.

## Hooks { #hooks }

This section is for enhancer authors. An enhancer can change each CFI that the
reader parses, and each CFI that it makes:

```typescript
// Runs each time `parseCfi` is called, before it parses the CFI.
reader.hookManager.register("cfi.beforeResolve", ({ cfi }) => {
  return cfiOfTheReader // or undefined, to keep `cfi`
})

// Runs after each CFI the reader makes.
reader.hookManager.register("cfi.afterGenerate", ({ cfi, spineItem }) => {
  return cfiToStore // or undefined, to keep `cfi`
})
```

The cbz enhancer uses both. It shows a wide image of a comic, a panorama, as
two spine items, but the CFIs it gives out point to the image in the archive.
Its `cfi.afterGenerate` hook changes each CFI the reader makes into that form,
and its `cfi.beforeResolve` hook changes it back. When several enhancers
register the same hook, each one gets the CFI that the one before it returned.
See [Hooks](/learn/hooks).

`parseCfi` runs only the hooks that are registered when it is called. Each
enhancer registers its hooks as it creates the reader, before the reader shows
a book. So the stored CFIs that an enhancer such as the annotations enhancer
parses once the book is loaded go through the hooks of every enhancer, in any
order.
