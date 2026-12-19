---
title: "Streamer enhancer"
description: "Open a book when you create the reader with @prose-reader/enhancer-streamer: pass a url or a File of an EPUB, a CBZ, a zip of images or a text file, with no service worker."
sidebar:
  label: "Streamer"
---

This enhancer opens a book when you create the reader. Pass `book`, a url or
a `File`, in place of `manifest` and `getResource`. It covers the usual case:
a reader in a page that opens an EPUB, a CBZ, a zip of images or a text file.

## Getting started

<!-- npm-readme: @prose-reader/enhancer-streamer install -->
```bash
npm install @prose-reader/enhancer-streamer @prose-reader/core @zip.js/zip.js rxjs
```

`@prose-reader/core`, `@zip.js/zip.js` and `rxjs` are peer dependencies. The
enhancer reads zip files with zip.js, so your app writes no zip code.

<!-- npm-readme: @prose-reader/enhancer-streamer usage -->
```typescript
import { createReader } from "@prose-reader/core"
import { streamerEnhancer } from "@prose-reader/enhancer-streamer"

const createBookReader = streamerEnhancer(createReader)

const reader = await createBookReader({ book: "/books/moby-dick.epub" })

reader.mount(document.getElementById("app")!)
```

A `File` that the user picks opens the same way, and every other option goes
to the reader:

```typescript
const reader = await createBookReader({
  book: input.files[0],
  pageTurnMode: "scrollable",
})
```

The creator is async, because the reader needs the book's manifest when it is
created. So this enhancer wraps the others:

```typescript
const createBookReader = streamerEnhancer(gesturesEnhancer(createReader))
```

## Options

- `book`: the url or the `File` of the book. The last segment of a url's
  path names the book, and a `File` keeps its own name. The name gives the
  format when the type does not, such as `.cbz` for a comic.
- `signal`: an `AbortSignal` that cancels the open. The creator then rejects
  and creates no reader.

The enhancer reads an EPUB, a CBZ or a zip of images with zip.js, and a text
file: one typed `text/plain` or named `.txt`. For another format, the creator
rejects with an error that says what to use instead. A failed fetch rejects
too.

## Lifecycle

A reader shows one book. The book stays open while the reader lives, and
`reader.destroy()` closes it. To open another book, destroy the reader and
create a new one.

zip.js reads each file of the book when the reader asks for it, so a `File`
is never loaded whole into memory. A book at a url is read with range
requests: only the zip's index and the files that the reader reads are
downloaded. The server has to answer range requests with
`Accept-Ranges: bytes`, and expose that header to a page on another origin
(`Access-Control-Expose-Headers`). Otherwise the enhancer downloads the book
once.

## How it works

The enhancer runs a [`Streamer`](/learn/streamer) in the page, and gives the
reader the manifest and the `getResource` that the streamer makes.
[Getting started](/get-started/getting-started#under-the-hood) shows the same
book opened without the enhancer.

Use the streamer and [`@prose-reader/archive-reader`](/archive-reader)
yourself when you need more:

- a [service worker](/learn/streamer/service-worker), which serves the book
  off the main thread and lets the reader load each document by its url;
- another format, such as a RAR or a PDF, with its `createArchiveFrom*`
  creator;
- [streamer hooks](/learn/streamer/hooks), such as the
  [comic hooks](/enhancers/cbz-and-comics-archives) that split double pages;
- a book that a server streams, or a [React Native](/learn/streamer/react-native) app.
