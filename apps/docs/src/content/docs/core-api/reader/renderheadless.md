---
title: "reader.renderHeadless()"
description: "Get the Document of a spine item, by index or id, without displaying it in the reader."
sidebar:
  label: "renderHeadless()"
---

Render a specific spine item document headless. Spine items can have more than one document iframe rendered (PDF for example render an extra canvas to show the page) but the document that matters to you is the one containing the actual content.

```typescript
const document$ = reader.renderHeadless(3)
```

## Reference

`renderHeadless(spineItem)`

```typescript
function renderHeadless(spineItem: SpineItemReference): Observable<Document | undefined>
```

### Parameters

* `spineItem`: A reference to a spine item (index, id, ...)

### Returns

```typescript
Observable<Document | undefined>
```

An observable that emits once, then completes. It emits the item's content as a document of its own, built by the item's renderer and never attached to the reader. For an HTML item it is the parsed resource; for a text file, the page the reader shows the file as; for a PDF page, the page's text layer.

It emits `undefined` when the spine item does not exist, or when its renderer cannot render it headless (an audio item, or an item the built-in renderer shows whose resource is none of an HTML document, an XML document and a text file, such as an image).

It errors when the render fails, such as on a network error. Subscribe again to retry.

```typescript
reader.renderHeadless(3).subscribe({
  next: (doc) => {
    if (!doc) return

    console.log(doc.body.textContent)
  },
  error: (error) => {
    console.error("The item could not be rendered", error)
  },
})
```
