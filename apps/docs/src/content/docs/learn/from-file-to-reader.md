---
title: "From a book file to the reader"
description: "The three structures a book goes through before prose shows it: the Archive of the file, the ResolvedArchive of the book, and the Manifest that the reader opens."
sidebar:
  label: "From file to reader"
---

A book goes through three structures before the reader shows it. Each one has its own job, and each one works without the next, so an app uses only the layers it needs.

```
book file ──createArchiveFrom*──▶ Archive ──resolveArchive──▶ ResolvedArchive ──streamer──▶ Manifest ──▶ createReader
```

| Structure | What it is | Made by | Read by |
| --- | --- | --- | --- |
| `Archive` | the container: the files of the book, and how to read each one | a `createArchiveFrom*` creator, or `createArchive` | `resolveArchive`, the streamer when it serves a resource |
| `ResolvedArchive` | the book: reading order and layout, table of contents, metadata, cover | `resolveArchive` | the streamer, a library app |
| `Manifest` | what the reader opens: each item with the url it loads the item from | the streamer, or the app | `createReader` |

## Archive: the container { #archive }

An `Archive` is one view of any book file: an EPUB or CBZ zip, a RAR, a PDF, a text, a list of urls. It lists the records of the file and gives the bytes of each one. Because every source becomes the same type, every tool that reads an `Archive` works with every source.

A creator makes the archive from the source. [Archive Reader](/archive-reader#creators) lists the creators, and shows how to [write your own](/archive-reader#writing-a-custom-source).

## ResolvedArchive: the book { #resolvedarchive }

`resolveArchive` reads what the archive means as a book: the reading order with the layout of each item, the table of contents, the metadata and the cover. It reads them from the documents of the book, such as the package document, the nav document, the NCX or a `ComicInfo.xml`. Without them, it guesses from the records: the files in path order, the images pre-paginated, the folders as the table of contents.

The result is plain JSON, and its paths are relative to the archive, with no url in them. An app can store it, show a book on a shelf from it, or read its metadata, with no reader at all. See [Resolving a publication](/archive-reader#resolving-a-publication).

When the source knows the structure of the book better than its files tell, such as the order of a list of urls or the outline of a PDF, its creator gives that structure with the archive. `resolveArchive` then uses it instead of what it would guess. See [Giving the structure of the book](/archive-reader#giving-the-structure-of-the-book).

## Manifest: what the reader opens { #manifest }

The reader reads only a `Manifest`. It does not know the format of the book. Each item of the manifest has the url that the reader loads it from, and the manifest carries the settings of the book that the reader uses, such as its layout and reading direction.

The streamer makes the manifest from the `ResolvedArchive`: it puts each path of the book under the url that the streamer serves the book from, and it serves each resource from the archive. A `ResolvedArchive` cannot be the manifest, because its paths have no url, and an app that only shows a shelf has no url to give them.

```typescript
import { createArchiveFromText } from "@prose-reader/archive-reader"
import { createReader } from "@prose-reader/core"
import { generateManifestFromArchive, Streamer } from "@prose-reader/streamer"

const archive = await createArchiveFromText("Hello world")
const streamer = new Streamer({ getArchive: async () => archive })
const manifest = await generateManifestFromArchive(archive)

const reader = createReader({
  manifest,
  getResource: (item) => streamer.fetchResource({ resourcePath: item.href }),
})
```

An app can also write its own manifest and serve its resources another way. The reader needs only the manifest and a way to get each resource. See [Streamer](/learn/streamer).

The urls of the manifest can be on another origin than the page, such as a CDN. That origin must allow the page with CORS, because the reader fetches each chapter, and a browser needs CORS for the fonts. Some parts of a chapter load only from the page's origin, such as script files, `<source>` elements and `srcset` candidates.
