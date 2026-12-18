---
title: "Getting started"
description: "Install @prose-reader/core and @prose-reader/enhancer-streamer, open an EPUB when you create the reader, render it in your page with mount(), and see what the enhancer does for you."
---

## Installation

<!-- npm-readme: @prose-reader/core install -->
```shell
npm install @prose-reader/core @prose-reader/enhancer-streamer @zip.js/zip.js rxjs
```

`@prose-reader/enhancer-streamer` opens a book file for the reader, and reads EPUB and CBZ files with `@zip.js/zip.js`. `rxjs` is a peer dependency of prose-reader and needs to be installed alongside, at 7.5.5 or any later 7.x (`^7.5.5`). 7.5.5 is the first rxjs whose `exports` include its type declarations, which TypeScript needs to resolve them with `bundler`, `node16` or `nodenext` module resolution.

Every `@prose-reader/*` package is published as an ES module only, and declares `node >=22.12` in its `engines` field. `import` and bundlers, Metro included, load the packages directly. On Node, `require()` needs the `require(esm)` support that landed unflagged in Node 22.12. TypeScript 5.0 or later resolves their types with `bundler` module resolution, and with `node16` or `nodenext` from an ES module file. A CommonJS file needs `nodenext` and TypeScript 5.8 or later.

## Create your reader & load your book { #create-your-reader-and-load-your-book }

The reader renders in a container of your page. This example uses a full screen container, but the container can have any size.

`index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />

    <style>
      body,
      html,
      #app {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
      }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="./index.ts"></script>
  </body>
</html>
```

`index.ts`

<!-- npm-readme: @prose-reader/core usage -->
```typescript
import { createReader } from "@prose-reader/core"
import { streamerEnhancer } from "@prose-reader/enhancer-streamer"

const createBookReader = streamerEnhancer(createReader)

const reader = await createBookReader({ book: "/books/accessible_epub_3.epub" })

reader.mount(document.getElementById("app")!)
```

You should now see the book in the page.

An [enhancer](/learn/enhancers) wraps `createReader` to add a feature to the reader. This one adds the `book` option: a url or a `File` of an EPUB, a CBZ, a zip of images or a text file. A reader is tied to one book: to open another one, call `reader.destroy()` and create a new reader. The [streamer enhancer](/enhancers/streamer) page gives its options.

## Under the hood { #under-the-hood }

A reader opens a book from two options: the book's `manifest`, and a `getResource` that gives each resource of the book. The enhancer makes both with a [streamer](/learn/streamer) in the page. Here is the same book, opened without the enhancer:

```typescript
import { createArchiveFromZipJs } from "@prose-reader/archive-reader/archives/createArchiveFromZipJs"
import { createReader } from "@prose-reader/core"
import { Streamer } from "@prose-reader/streamer"
import { BlobReader, ZipReader } from "@zip.js/zip.js"

const bookFile = await (await fetch("/books/accessible_epub_3.epub")).blob()
const streamer = new Streamer({
  getArchive: async () =>
    createArchiveFromZipJs(new ZipReader(new BlobReader(bookFile)), {
      name: "accessible_epub_3.epub",
    }),
})
const manifest = await (await streamer.fetchManifest()).json()

const reader = createReader({
  manifest,
  getResource: (item) => streamer.fetchResource({ resourcePath: item.href }),
})

reader.mount(document.getElementById("app")!)
```

`@prose-reader/archive-reader` turns the file into an archive, and the streamer makes the manifest and the resources from it. Write it yourself when you need more than the enhancer gives, such as a [service worker](/learn/streamer/service-worker), another format such as a RAR or a PDF, or [streamer hooks](/learn/streamer/hooks).

Explore the next sections to add features such as navigation, gestures and annotations.
