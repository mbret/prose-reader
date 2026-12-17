---
title: "Getting started"
description: "Install @prose-reader/core and @prose-reader/streamer, open an EPUB with openBook(), and render it in your page with createReader() and mount()."
---

## Installation

<!-- npm-readme: @prose-reader/core install -->
```shell
npm install @prose-reader/core @prose-reader/streamer rxjs
```

`@prose-reader/core` is the reader: it lays out and renders the book. `@prose-reader/streamer` opens the book file and serves its content to the reader. `rxjs` is a peer dependency of prose and needs to be installed alongside, at 7.5.5 or any later 7.x (`^7.5.5`). 7.5.5 is the first rxjs whose `exports` include its type declarations, which TypeScript needs to resolve them with `bundler`, `node16` or `nodenext` module resolution.

Every `@prose-reader/*` package is published as an ES module only, and declares `node >=22.12` in its `engines` field. `import` and bundlers, Metro included, load the packages directly. On Node, `require()` needs the `require(esm)` support that landed unflagged in Node 22.12. TypeScript 5.0 or later resolves their types with `bundler` module resolution, and with `node16` or `nodenext` from an ES module file. A CommonJS file needs `nodenext` and TypeScript 5.8 or later.

## Create your reader & load your book { #create-your-reader-and-load-your-book }

Give the reader an element to render the book in. The reader fills the element, whatever its size. Here, the element fills the page:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      html, body, #app { margin: 0; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="./index.ts"></script>
  </body>
</html>
```

Then open a book and render it in the element:

<!-- npm-readme: @prose-reader/core usage -->
```typescript
import { createReader } from "@prose-reader/core"
import { openBook } from "@prose-reader/streamer"

const reader = createReader(await openBook("/accessible_epub_3.epub"))

reader.mount(document.getElementById("app")!)
```

You should now see the book.

## What the example does

- `openBook` fetches the EPUB and reads it in the page. It returns the book's `manifest`, which lists its metadata, its reading order and its resources, and a `getResource` function that serves each resource from the file. Both are options of `createReader`. `openBook` also opens a `File` the user picks, a CBZ, or any other format: see [Streamer in your web app](/learn/streamer/web-dom).
- `createReader` creates a reader for that book. A reader reads one book: to open another one, destroy the reader with `reader.destroy()` and create a new reader.
- `mount` renders the book in the element. You can mount a reader only once. The element must belong to the reader's document, the ambient `document` by default. To render in another document, such as the `contentDocument` of an iframe, pass that document as `ownerDocument` to `createReader`.

To give the reader other options, spread the book into them:

```typescript
const reader = createReader({
  ...(await openBook("/accessible_epub_3.epub")),
  spreadMode: "always",
})
```

## Next steps

`openBook` does the work of a server in the page's main thread. For an app in production, serve the book from a [service worker](/learn/streamer/service-worker) or a [server](/learn/streamer/node): the reader then loads each chapter by its URL, with every resource the chapter references.

Explore the next sections to add features such as [navigation](/learn/navigation), [gestures](/enhancers/gestures) or [annotations](/learn/annotations).
