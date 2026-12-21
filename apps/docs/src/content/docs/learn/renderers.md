---
title: "Renderers"
description: "Pick the renderer of each spine item with getRenderer, and write your own by extending DocumentRenderer, shown with a complete image renderer."
---

A renderer displays the document of one spine item: a chapter in a frame, a PDF page, the page of an audio track. The reader creates one for each item, from the `getRenderer` option. An item it gets no renderer for is displayed by the html renderer that `createReader` comes with. The [PDF](/enhancers/pdf) and [audio](/enhancers/audio) enhancers bring their own for their items.

## Choosing a renderer

`getRenderer` receives each spine item, and returns a function that creates its renderer, or `undefined` to leave the item to the default one.

```typescript
const reader = createReader({
  getRenderer: (item) =>
    item.mediaType?.startsWith("image/")
      ? (params) => new ImageRenderer(params)
      : undefined,
})

reader.load({ manifest })
```

An enhancer that brings a renderer keeps the one its options give. It only provides its own for the items they leave to the default, as the PDF and audio enhancers do.

```typescript
const reader = next({
  ...options,
  getRenderer: (item) =>
    options.getRenderer?.(item) ??
    (isMyKindOfItem(item) ? (params) => new MyRenderer(params) : undefined),
})
```

## Writing a renderer

A renderer extends `DocumentRenderer`, which runs the lifecycle of its document: it loads and unloads the document when the reader asks, one document at a time, and runs the document [hooks](/learn/hooks) around each step. The renderer implements the steps.

| Method | What it does |
| --- | --- |
| `onCreateDocument()` | Creates the element that holds the document, and emits it. Do not attach it to the dom yet. |
| `onLoadDocument()` | Loads the document, and attaches it with `attach()` once it is ready to be in the dom. The document is loaded once the observable emits or completes, and the `item.onDocumentLoad` hooks have run. An error fails the load. |
| `onLayout(params)` | Lays the document out for `params.layoutInputs`, and emits its size. Only the first size counts, and the item's width is rounded up to whole pages. `undefined`, or a completion with no size, keeps the size of the last layout at the same page size and page turn mode, or else gives the item its minimum width: one page, or a whole spread. An error, thrown or emitted, counts as `undefined`, and the reader [reports it](/learn/error-handling#errors-the-reader-recovers-from). A newer layout of the spine can cancel it. The reader then unsubscribes from the observable that it returned. |
| `onUnload()` | Releases what the document holds, such as object urls or render tasks. Synchronous. |
| `onRenderHeadless()` | Emits the item's document, built without displaying it, for [renderHeadless()](/core-api/reader/renderheadless), or `undefined` when the item has none. |
| `getDocumentFrame()` | The frame the document is in, when there is one. The `item.onDocumentLoad` hooks set the document up through it. Once the spine item is loaded, the document is its `loadedDocument`, which is where to read the book's content. |

`params.layoutInputs` holds what the layout lays the book out for: the `viewportSize`, `isSpread`, the `pageSize` and the `settings` when the layout started. Lay the document out for these, not for `this.viewport` or `this.settings`: the viewport can be resized and the settings can change while the layout runs, before the reader lays out the next one.

It can also override the `renditionLayout`, `writingMode` and `readingDirection` getters when it knows them from its document. The spine item is `this.item`, its resource is fetched with `this.resourcesHandler`, and the reader's `this.context`, `this.settings` and `this.viewport` are at hand. `this.bookContext` holds what the reader knows about the book, such as its `manifest`.

A renderer that knows from its item, without a load, that what it displays has no text overrides the `mayContainText` getter to say `false`. A feature that only reads the text of the book, such as the [narration](/enhancers/narration#how-it-works), then does not load the item. The html renderer says it for an image, except an SVG one, and the audio renderer for a track.

A renderer that lays its text out as one column, as tall as the text, overrides `isLaidOutAsOneColumn(layoutInputs)` to say `true` for those layouts. The reader then does not cut the text into columns, one for each page. The html renderer says it for the [text it scrolls](/learn/page-turn-mode#text-in-scrollable-mode).

The reader lays a renderer out in every load status, a load in progress included. A renderer that measures its document gives `undefined` unless `this.value.loadStatus` is `loaded`, as the html renderer does for a reflowable document. A size measured in another status is not the size of the document.

### The document container

The element `onCreateDocument()` emits is the renderer's `documentContainer` until the document is released. `DocumentRenderer` looks after it:

* It marks it with the `prose-reader-document-container` class and runs the `item.onDocumentCreated` hooks on it, then calls `onLoadDocument()`.
* When the document is released, because it is unloaded, its load fails or the reader is destroyed, it runs the `item.onDocumentUnload` hooks on it, then `onUnload()`. The container is still the `documentContainer`, and still attached if it was, while they run. Then it removes the container from the dom.

A renderer attaches the container once its document is ready, and never removes it itself. `onCreateDocument()` is only called once the previous document, if any, has been released.

### Example

Shows an image as a page of its own, without a frame. `onUnload()` finds the image it releases in `documentContainer`.

```typescript
import {
  DocumentRenderer,
  type DocumentRendererLayoutParams,
  isHtmlTagElement,
  setStylePropertyIfChanged,
} from "@prose-reader/core"
import { EMPTY, from, of, switchMap } from "rxjs"

class ImageRenderer extends DocumentRenderer {
  onCreateDocument() {
    const image = this.containerElement.ownerDocument.createElement("img")

    image.style.objectFit = "contain"

    return of(image)
  }

  onLoadDocument() {
    const image = this.documentContainer

    if (!isHtmlTagElement(image, "img")) return EMPTY

    return from(this.resourcesHandler.fetchResource()).pipe(
      switchMap((response) => from(response.blob())),
      switchMap((blob) => {
        image.src = URL.createObjectURL(blob)
        this.attach()

        return from(image.decode())
      }),
    )
  }

  onLayout({ layoutInputs }: DocumentRendererLayoutParams) {
    const { width, height } = layoutInputs.pageSize
    const image = this.documentContainer

    if (image) {
      setStylePropertyIfChanged(image.style, "width", `${width}px`)
      setStylePropertyIfChanged(image.style, "height", `${height}px`)
    }

    return of({ width, height })
  }

  onUnload() {
    const image = this.documentContainer

    if (isHtmlTagElement(image, "img") && image.src.startsWith("blob:")) {
      URL.revokeObjectURL(image.src)
    }
  }

  onRenderHeadless() {
    return of(undefined)
  }

  getDocumentFrame() {
    return undefined
  }

  get renditionLayout(): "pre-paginated" {
    return "pre-paginated"
  }

  get mayContainText() {
    return false
  }
}
```
