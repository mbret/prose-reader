---
title: "Streamer in your web app"
description: "Open a book in your page with openBook(), with no server and no service worker: an EPUB or CBZ from a url or a File, or any archive."
sidebar:
  label: "Web (dom)"
---

`openBook` streams a book from the page itself, with no server and no service worker. The page reads the archive, generates the manifest and serves each resource to the reader:

```typescript
import { createReader } from "@prose-reader/core"
import { openBook } from "@prose-reader/streamer"

const reader = createReader(await openBook("/books/accessible_epub_3.epub"))

reader.mount(document.getElementById("app")!)
```

It suits a first reader, a prototype, or an app that opens the files its user picks. In production, prefer to stream from a [service worker](/learn/streamer/service-worker): the archive work leaves the page's main thread, and the reader loads each chapter by its URL, with every resource the chapter references. See [Resources](#resources).

## What `openBook` opens

| You pass | `openBook` |
| --- | --- |
| A url, as a `string` or a `URL` | Fetches it and reads the response as a zip. The last segment of the response's url, after redirects, names the book, such as `accessible_epub_3.epub`, and the response's content type is the book's declared media type. A response that is not ok fails `openBook` with its status. |
| A `Blob`, such as a `File` | Reads it as a zip. A `File` names the book, and the blob's type is the book's declared media type. |
| An [`Archive`](/archive-reader#the-archive-contract) | Serves it as it is. |

A zip is an EPUB, a CBZ or a zip of images. [`createArchiveFromZip`](/archive-reader#from-a-zip-file) reads it, with no library. For any other format, create the archive with one of the [creators](/archive-reader#creators) and pass it:

```typescript
import { createArchiveFromText } from "@prose-reader/archive-reader"
import { openBook } from "@prose-reader/streamer"

const book = await openBook(await createArchiveFromText(text))
```

The book's name and declared media type give the manifest its `filename` and its `mediaType`, and tell the [comic hooks](/enhancers/cbz-and-comics-archives) a CBZ. A comic's pages are read in the order the zip lists them. To name the book, to read the pages in the order of their names, or to fetch the book with options of your own, such as credentials, create the archive yourself:

```typescript
import { createArchiveFromZip } from "@prose-reader/archive-reader"
import { openBook } from "@prose-reader/streamer"

const response = await fetch(url, { credentials: "include" })
const archive = await createArchiveFromZip(await response.blob(), {
  name: "issue-1.cbz",
  orderByAlpha: true,
})
const book = await openBook(archive)
```

## The opened book

`openBook` returns an `OpenedBook`, the two options a reader needs to read the book:

```typescript
type OpenedBook = {
  manifest: Manifest
  getResource: (item: Manifest["items"][number]) => Observable<Response>
}
```

Pass it to `createReader` as it is, or spread it into the reader's options:

```typescript
const reader = createReader({
  ...(await openBook(file)),
  spreadMode: "always",
})
```

## Hooks

`openBook` takes the [hooks](/learn/streamer/hooks) of a streamer as its `hooks` option, such as the ones of [`@prose-reader/cbz`](/enhancers/cbz-and-comics-archives):

```typescript
import { streamerHooks } from "@prose-reader/cbz"
import { openBook } from "@prose-reader/streamer"

const book = await openBook("/comics/issue-1.cbz", { hooks: streamerHooks })
```

## Resources

`getResource` serves each resource as a `Response`, as a [`Streamer`](/learn/streamer/api-reference#streamer) serves it over HTTP. A resource it cannot serve is a `500` response, and its error goes to `console.error`.

The reader builds each chapter from its `Response` and loads it from a blob URL, where a relative reference reaches neither the network nor a service worker. From `getResource`, the reader loads the chapter's images, videos and audio, its SVG images, its `<link>` elements such as stylesheets, and the fonts those stylesheets declare. Anything else that the chapter references does not load, such as a script's `src`, a `<source>` element, a `srcset` candidate or a stylesheet's background image. Streamed from a [service worker](/learn/streamer/service-worker), all of them load.

## Closing the archive

A zip that `openBook` reads holds nothing to release. An archive you pass stays yours: `openBook` never closes it. Close it once you destroy the reader:

```typescript
reader.destroy()
await archive.close()
```

## Browser support

`createArchiveFromZip` inflates the zip with the browser's `DecompressionStream` and its `deflate-raw` format: Chrome and Edge 103, Firefox 113, and Safari 16.4 on macOS and iOS. Node has it in every version that prose supports, 22.12 and later.
