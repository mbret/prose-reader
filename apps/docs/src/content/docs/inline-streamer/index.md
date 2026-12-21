---
title: "Inline Streamer"
description: "Open a book in the page with openBook from @prose-reader/inline-streamer: a url or a File of an EPUB, a CBZ, a zip of images or a text file, with no service worker."
---

`openBook` opens a book in the page and gives the reader the two options it
needs: the book's `manifest`, and a `getResource` for its resources. It covers
the usual case: a reader in a page that opens an EPUB, a CBZ, a zip of images
or a text file, from a url or from a `File`.

## Getting started

<!-- npm-readme: @prose-reader/inline-streamer install -->
```bash
npm install @prose-reader/inline-streamer @zip.js/zip.js rxjs
```

`@zip.js/zip.js` and `rxjs` are peer dependencies. `openBook` reads zip files
with zip.js, so your app writes no zip code.

<!-- npm-readme: @prose-reader/inline-streamer usage -->
```typescript
import { createReader } from "@prose-reader/core"
import { openBook } from "@prose-reader/inline-streamer"

const book = await openBook("/books/moby-dick.epub")

const reader = createReader({
  manifest: book.manifest,
  getResource: book.getResource,
})

reader.mount(document.getElementById("app")!)
```

A `File` that the user picks opens the same way:

```typescript
const book = await openBook(input.files[0])
```

## Options

`openBook(book, { signal })` takes:

- `book`: the url or the `File` of the book. The last segment of a url's
  path names the book, and a `File` keeps its own name. The name gives the
  format when the type does not, such as `.cbz` for a comic.
- `signal`: an `AbortSignal` that cancels the open. `openBook` then rejects
  and leaves no book open.

`openBook` reads an EPUB, a CBZ or a zip of images with zip.js, and a text
file: one typed `text/plain` or named `.txt`. For another format, it rejects
with an error that says what to use instead. A failed fetch rejects too.

## Lifecycle

The book stays open until you call `book.close()`. A reader shows one book,
but a book can serve one reader after another, such as each reader that
[react-reader](/react-reader/introduction) creates. Close the book after you
destroy its last reader:

```typescript
reader.destroy()
await book.close()
```

zip.js reads each file of the book when the reader asks for it, so a `File`
is never loaded whole into memory. A book at a url is read with range
requests: only the zip's index and the files that the reader reads are
downloaded. The server has to answer range requests with
`Accept-Ranges: bytes`, and expose that header to a page on another origin
(`Access-Control-Expose-Headers`). Otherwise `openBook` downloads the book
once.

## How it works

`openBook` runs a [`Streamer`](/learn/streamer) in the page, and gives the
reader the manifest and the `getResource` that the streamer makes.
[Getting started](/get-started/getting-started#under-the-hood) shows the same
book opened without `openBook`.

Use the streamer and [`@prose-reader/archive-reader`](/archive-reader)
yourself when you need more:

- a [service worker](/learn/streamer/service-worker), which serves the book
  off the main thread and lets the reader load each document by its url;
- another format, such as a RAR or a PDF, with its `createArchiveFrom*`
  creator;
- [streamer hooks](/learn/streamer/hooks), such as the
  [comic hooks](/enhancers/cbz-and-comics-archives) that split double pages;
- a book that a server streams, or a [React Native](/learn/streamer/react-native) app.
