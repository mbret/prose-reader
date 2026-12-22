---
title: "Core utilities"
description: "@prose-reader/core helpers: observeBookBoundaryReached() tells when the user reaches the start or end of the book, holding the end back while items load, getNextNodeInDocumentOrder() steps through a document's nodes, and isElement() tells the elements from the other nodes."
sidebar:
  label: "utilities"
---

#### `observeBookBoundaryReached(reader)` { #observebookboundaryreached-reader }

Product-level "user reached the start/end of the book" signal with last-item readiness so `"end"` events are withheld while the spine is still growing through lazy loads. `"start"` passes through immediately.

```typescript
observeBookBoundaryReached(reader)
```

#### `getNextNodeInDocumentOrder(node, { skipDescendants })`

The node after `node` in document order: its first child, or, with `skipDescendants` or when it has none, the next sibling of `node` or of its closest ancestor that has one. It never returns an ancestor of `node`, and returns `null` past the end of the document. An enhancer steps with it through the nodes of an element or of a range.

```typescript
const readDescendants = (element: Element, read: (node: Node) => void) => {
  const nodeAfterElement = getNextNodeInDocumentOrder(element, {
    skipDescendants: true,
  })
  let node = getNextNodeInDocumentOrder(element, { skipDescendants: false })

  while (node && node !== nodeAfterElement) {
    read(node)
    node = getNextNodeInDocumentOrder(node, { skipDescendants: false })
  }
}
```

#### `isElement(value)`

Whether a value is an element, of any namespace: an HTML element, an `svg` or a `math`. TypeScript then knows it as an `Element`. Use it in place of `instanceof Element`, which is `false` for the elements of a book: they belong to the window of their iframe.

```typescript
const isInsideFigure = (event: Event) =>
  isElement(event.target) && event.target.closest("figure") !== null
```
