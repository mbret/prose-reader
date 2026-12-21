---
title: "MOBI to EPUB"
description: "Read a Kindle .mobi or .azw3 file as the files of an EPUB with @prose-reader/mobi-to-epub: one file at a time, without the whole book in memory, in a page, a worker or Node."
sidebar:
  label: "About"
---

`@prose-reader/mobi-to-epub` reads a Kindle `.mobi` or `.azw3` file as the files of an EPUB. Each file is converted when you read it, from the records of the book it needs, so the book is never loaded whole. It has no dependencies, no DOM and no zip library: it runs in a page, a worker, a service worker or Node, and you write the EPUB with the zip library of your choice.

It converts KF8 (AZW3) books and MOBI 7 books, the format of older Kindles. A file that holds both editions, as KindleGen writes them, is converted from its KF8 edition, or from its MOBI 7 edition when the KF8 edition cannot be read. A fixed-layout KF8 book becomes a `pre-paginated` EPUB, whether its header says so or each page gives its size, as Calibre writes them. Kindle's KFX format is not supported. Where the platform has no `DecompressionStream`, the EPUB leaves out the compressed fonts of a KF8 book.

To read a `.mobi` book in prose, open it with [`createArchiveFromMobi`](/archive-reader#from-a-kindle-mobi-book) of `@prose-reader/archive-reader`, which uses this package.

## Installation

<!-- npm-readme: @prose-reader/mobi-to-epub install -->
```bash
npm install @prose-reader/mobi-to-epub
```

## Usage

`openMobi` takes a `Blob` or a `File` and resolves with the EPUB's files. `entries()` converts them one at a time, in the order an EPUB zip holds them, so you can write the zip as you go. This example writes an `.epub` with [zip.js](https://gildas-lormeau.github.io/zip.js/):

<!-- npm-readme: @prose-reader/mobi-to-epub usage -->
```ts
import { openMobi } from "@prose-reader/mobi-to-epub"
import { BlobWriter, Uint8ArrayReader, ZipWriter } from "@zip.js/zip.js"

const book = await openMobi(file)
const zip = new ZipWriter(new BlobWriter("application/epub+zip"), {
  extendedTimestamp: false,
})

for await (const { path, data } of book.entries()) {
  // An EPUB starts with `mimetype`, stored without compression.
  await zip.add(path, new Uint8ArrayReader(data), {
    level: path === "mimetype" ? 0 : 6,
    dataDescriptor: path !== "mimetype",
  })
}

const epub = await zip.close()
```

`book.files` lists the files by `path`, and `book.getFile(path)` converts one of them. A chapter also has an `estimatedSize`: the length of its text in the book, close to the length of the converted file. Use it to weigh the chapters against each other, such as for a reading progress, without converting them.

## Reading from another source

`openMobi` also takes a `RandomAccessReader`: the size of the file and a function that reads a range of it. Any source that can read a range works, such as a Node file handle or HTTP range requests.

```ts
import { open } from "node:fs/promises"
import { openMobi } from "@prose-reader/mobi-to-epub"

const handle = await open("book.mobi")
const { size } = await handle.stat()

const book = await openMobi({
  size,
  read: async (offset, length) => {
    const bytes = new Uint8Array(Math.min(length, size - offset))
    await handle.read(bytes, 0, bytes.length, offset)
    return bytes
  },
})
```

Opening a book reads its headers, its indexes and the first bytes of each image, font and stylesheet. A MOBI 7 book is also read whole once, to find its chapters and the targets of its links: only their offsets are kept. A KF8 book has them in its indexes, so opening it reads only the head of its first chapter. When that chapter gives a page size, as in a fixed-layout book from Calibre, or when the book has SVG images, opening reads every chapter once. Converting a file then reads only the records of that file. Keep the source readable until you are done with the book.

## Strict XHTML

The chapters of a KF8 book are XHTML already, and `htmlToXhtml` does not apply to them. MOBI 7 markup is HTML, often not well formed, and the chapters stay HTML: their files end in `.html` and the package declares them `text/html`. A browser, and so prose, reads them. A strict EPUB reader may refuse them, since an EPUB expects XHTML.

To write XHTML, pass `htmlToXhtml`. It receives the HTML document of each chapter and its path, and returns an XHTML document. The chapters then end in `.xhtml` and the package declares them `application/xhtml+xml`. On a page, the browser's parser does it:

```ts
const book = await openMobi(file, {
  htmlToXhtml: (html) =>
    new XMLSerializer().serializeToString(
      new DOMParser().parseFromString(html, "text/html"),
    ),
})
```

`DOMParser` does not exist in workers or Node: use a parser such as [htmlparser2](https://github.com/fb55/htmlparser2) there.

## Errors

`openMobi` rejects with a `MobiError` when it cannot convert the file. Its `reason` says why:

- `not-mobi`: the file is not a MOBI book.
- `drm`: the book is encrypted. It is never decrypted.
- `unsupported-compression`: the text uses a compression the package does not know.
- `corrupt`: a structure of the file is not valid.

```ts
import { MobiError, openMobi } from "@prose-reader/mobi-to-epub"

try {
  await openMobi(file)
} catch (error) {
  if (error instanceof MobiError && error.reason === "drm") {
    // Tell the user that the book is protected.
  }
}
```

## Credits

The reading of the MOBI format follows [foliate-js](https://github.com/johnfactotum/foliate-js), MIT licensed. Its notice is in the package's `LICENSE` file.
