---
title: "reader.cfi"
description: "The reader.cfi reference: read a CFI once with parseCfi, then find its spine item and its node from that read, and generate the CFI of a page, a node or a range."
sidebar:
  label: ".cfi"
---

The reference for `reader.cfi`, which reads and generates the
[CFIs](https://idpf.org/epub/linking/cfi/) of the book. A CFI names a spine
item, and can name a place in the document of that item.

## Reading a CFI { #reading-a-cfi }

`parseCfi` is the only method that takes a CFI as a string. The other methods
take what it returns. Read a CFI once, and pass the read to each method that
needs it:

```typescript
const parsedCfi = reader.cfi.parseCfi(bookmark.cfi)

if (parsedCfi?.isRootCfi) {
  // The CFI names its spine item only: it stands for the start of the item.
}

const { node, range } = reader.cfi.resolveCfi(parsedCfi)
```

Each read runs the `cfi.beforeResolve` hooks (see [Hooks](#hooks)), then parses
the CFI. A CFI that is read again costs both again.

### `.parseCfi()` { #parsecfi }

```typescript
parseCfi(cfi: string): ProseParsedCfi | undefined

type ProseParsedCfi = {
  parsed: ParsedCfi
  itemIndex: number
  isCfiRange: boolean
  isRootCfi: boolean
}
```

Reads a CFI, as the `cfi.beforeResolve` hooks transform it. It returns
`undefined` for a CFI that cannot be read, such as a stored string that is not
a CFI.

| Field | Meaning |
| --- | --- |
| `parsed` | The CFI as `parse` of [`@prose-reader/cfi`](/cfi) reads it |
| `itemIndex` | The index of the spine item the CFI names. A CFI without a spine item step names the first spine item |
| `isCfiRange` | Whether the CFI is written as a range |
| `isRootCfi` | Whether the CFI names only its spine item, and no place in it. It stands for the start of the item |

The spine item a CFI names is the one at its `itemIndex`:

```typescript
const spineItem = reader.spineItemsManager.get(parsedCfi?.itemIndex)
```

It is `undefined` when the book does not have that item, and for a CFI that
cannot be read.

### `.resolveCfi()` { #resolvecfi }

```typescript
resolveCfi(parsedCfi: ProseParsedCfi | undefined): {
  node: Node | null
  offset?: number
  range?: Range | null
  spineItem?: SpineItem
}
```

The node, the offset and the range a read CFI points to, in the document of
its spine item, and that spine item. `range` is set for a CFI written as a
range.

- While the item has no loaded document, `node` is `null`.
- For a CFI whose path leads to nothing in the document, `node` is `null`.
- For a spine item the book does not have, and for `undefined`, there is no
  node and no `spineItem`.

## Generating a CFI { #generating-a-cfi }

Each method returns a CFI as a string, as the `cfi.afterGenerate` hooks
transform it. A node or a range boundary outside the root element of its
document, such as the document itself, gets the CFI of its spine item.

```typescript
generateRootCfi(item: Manifest["spineItems"][number]): string

generateCfiForSpineItemPage(params: {
  spineItem: Manifest["spineItems"][number]
  pageNode: { node: Node; offset?: number }
}): string

generateCfiFromRange(range: Range, item: Manifest["spineItems"][number]): string

generateCfiForPage(
  item: Manifest["spineItems"][number],
  page: (typeof reader.spine.pages.value.pages)[number],
): string
```

| Method | The CFI of |
| --- | --- |
| `generateRootCfi` | The spine item only, its start |
| `generateCfiForSpineItemPage` | A node of the item's document, and the offset in it |
| `generateCfiFromRange` | A range of the item's document. The CFI is a range |
| `generateCfiForPage` | The first visible node of the page, or the spine item when the page has none |

## Hooks { #hooks }

An enhancer can map the CFIs it stores onto the spine items of the reader, and
back. The cbz enhancer does so for a panorama that the reader splits into two
spine items: a stored CFI names the image of the archive.

```typescript
// Runs before each read of `parseCfi`.
reader.hookManager.register("cfi.beforeResolve", ({ cfi }) => {
  return cfiOfTheReader // or undefined, to keep `cfi`
})

// Runs after each generated CFI.
reader.hookManager.register("cfi.afterGenerate", ({ cfi, spineItem }) => {
  return cfiToStore // or undefined, to keep `cfi`
})
```

Each hook gets the CFI as the hooks registered before it left it. See
[Hooks](/learn/hooks).

A read keeps what the hooks registered when it was made gave, and a hook
registered later does not change it. An enhancer registers its hooks once the
enhancers it wraps have created the reader. So put an enhancer that registers
a `cfi.beforeResolve` hook inside the enhancers that read CFIs while the reader
is created, such as the annotations enhancer given `annotations$`:

```typescript
const reader = annotationsEnhancer(cbzEnhancer(createReader))({
  manifest,
  annotations: { annotations$ },
})
```
