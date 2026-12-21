---
title: "Archive Reader"
description: "Turn an EPUB, CBZ, CBR, MOBI, PDF or text file into an archive, then resolve its metadata, cover, reading order and table of contents with resolveArchive()."
---

:::caution
On Node, this package requires `>=22.12`. Like every `@prose-reader/*` package, it
is published as an ES module only, so reaching it through `require()` needs the
`require(esm)` support that landed unflagged in Node 22.12. `import` and bundler
builds are unaffected. See [Installation](/get-started/getting-started#installation).
:::

**`@prose-reader/archive-reader`** is the "book container in → resolved publication out" package: a standalone library usable by any reading or library app, prose or not. An **archive** is its environment-agnostic view of a book's container (an EPUB zip, a CBZ, a folder of images, a PDF, a list of URLs…) — the `Archive` type, the `createArchiveFrom*` creators and the whole resolve layer live here. The [streamer](/learn/streamer) is one consumer among others: its `generateManifestFromArchive` is `resolveArchive` plus a mapping into serving space.

<!-- npm-readme: @prose-reader/archive-reader install -->
```bash
npm install @prose-reader/archive-reader jszip
```

Install the library of the creator you use with it: `jszip` for the example below. Each one is an optional peer dependency, see [Creators](#creators).

Whatever the source, the first step is always to turn it into an `Archive` with a `createArchiveFrom*` creator; the flagship second step is `resolveArchive`:

<!-- npm-readme: @prose-reader/archive-reader usage -->
```typescript
import { resolveArchive } from "@prose-reader/archive-reader"
import { createArchiveFromJszip } from "@prose-reader/archive-reader/archives/createArchiveFromJszip"
import JSZip from "jszip"

const zip = await JSZip.loadAsync(await (await fetch("book.epub")).blob())
const archive = await createArchiveFromJszip(zip, { name: "book.epub" })
const { metadata, readingOrder, toc } = await resolveArchive(archive)
```

## The archive contract

```typescript
type FileRecord = {
  dir: false
  basename: string
  uri: string
  /** Uncompressed byte length, or `0` when unknown. */
  size: number
  encodingFormat?: string
  blob: () => Promise<Blob>
  arrayBuffer: () => Promise<ArrayBuffer>
}

type DirectoryRecord = {
  dir: true
  basename: string
  uri: string
}

type ArchiveRecord = FileRecord | DirectoryRecord

type Archive = {
  /** Container filename when known (used as a detection signal — never fabricate it). */
  filename?: string
  /** Container-level media type, e.g. `application/vnd.comicbook+zip` for a CBZ. */
  encodingFormat?: string
  records: ArchiveRecord[]
  /** What the creator knows about the book that its records cannot tell. */
  structure?: ArchiveStructure
  /** `uri` → record index, built once by `createArchive` for O(1) lookups. */
  recordsByUri: ReadonlyMap<string, ArchiveRecord>
  close: () => Promise<void>
}
```

A few rules of thumb:

- **Bytes** come from `record.blob()` or `record.arrayBuffer()`.
- **Text** is read with `readRecordAsText(record)` (it decodes `arrayBuffer()` as UTF‑8). There is intentionally no `string()` accessor, so decoding a binary record is always a deliberate act at the call site.
- **Lookups** should go through `getArchiveFileRecordByUri(archive, uri)` (backed by `recordsByUri`) rather than scanning `archive.records`, since resource resolution is a per-fetch hot path.
- **Images** are identified with `isImageRecord(record)` (an `image/*` media type, by encoding format or filename) and listed with `getArchiveImageRecords(archive)` — the page listing of a comic or image container.
- Always build archives with `createArchive` (directly or via a creator) so `recordsByUri` is populated.

:::note
`filename` is optional and is used as a detection signal (e.g. CBZ detection keys off a `.cbz` extension). Don't invent one for synthetic archives such as URL lists.
:::

## Creators

| Creator | Import | Source | Notes |
| --- | --- | --- | --- |
| `createArchiveFromJszip` | `@prose-reader/archive-reader/archives/createArchiveFromJszip` | a loaded `JSZip` instance | optional peer dep `jszip` |
| `createArchiveFromZipJs` | `@prose-reader/archive-reader/archives/createArchiveFromZipJs` | a `zip.js` `ZipReader` instance | optional peer dep `@zip.js/zip.js`; browser/worker, multi-core, zip64 |
| `createArchiveFromLibArchive` | `@prose-reader/archive-reader/archives/createArchiveFromLibArchive` | a `libarchive.js` reader (rar, 7z, …) | optional peer dep `libarchive.js`; uses a web worker (not service-worker friendly) |
| `createArchiveFromUnzipper` | `@prose-reader/archive-reader/archives/createArchiveFromUnzipper` | an `unzipper` `CentralDirectory` | optional peer dep `unzipper`; node, random-access |
| `createArchiveFromNodeUnrarJs` | `@prose-reader/archive-reader/archives/createArchiveFromNodeUnrarJs` | a `node-unrar-js` `Extractor` (rar, cbr) | optional peer dep `node-unrar-js`; WASM-based |
| `createArchiveFromMobi` | `@prose-reader/archive-reader/archives/createArchiveFromMobi` | a Kindle `.mobi` file, as a `Blob` or a `RandomAccessReader` | converts KF8 (AZW3) and MOBI 7 to EPUB with [`@prose-reader/mobi-to-epub`](/mobi-to-epub), one file at a time |
| `createArchiveFromArrayBufferList` | `@prose-reader/archive-reader` | a list of `{ name, size, isDir, data() }` | environment-agnostic |
| `createArchiveFromText` | `@prose-reader/archive-reader` | a `string` or `Blob` of text | wraps plain text as a single-page reflowable book |
| `createArchiveFromUrls` | `@prose-reader/archive-reader` | a list of image URLs | pre-paginated; URLs must be same-origin or CORS-enabled; declare the type of book the list stands for as `encodingFormat` |
| `createArchiveFromPdf` | `@prose-reader/enhancer-pdf` | a `pdfjs-dist` loading task, from `getDocument` | see [PDF enhancer](/enhancers/pdf) |
| `createArchiveFromExpoFileSystemNext` | `@prose-reader/react-native` | an `expo-file-system` `Directory` | see [React Native](/learn/streamer/react-native) |

The `jszip`, `zip.js`, `libarchive.js`, `unzipper` and `node-unrar-js` creators ship as **subpath exports** so the underlying library stays an *optional* peer dependency — you only install (and bundle) the one you use. `createArchiveFromMobi` is a subpath export too, so an app that does not import it bundles no MOBI code.

### From a JSZip archive (browser)

```typescript
import { createArchiveFromJszip } from "@prose-reader/archive-reader/archives/createArchiveFromJszip"
import JSZip from "jszip"

const zip = await JSZip.loadAsync(await (await fetch("book.epub")).blob())
const archive = await createArchiveFromJszip(zip, { name: "book.epub" })
```

### From a zip.js archive (browser/worker) { #from-a-zip.js-archive-browser-worker }

[zip.js](https://github.com/gildas-lormeau/zip.js) supports multi-core compression, web streams and zip64, which makes it a good fit for large containers in the browser or a service worker.

```typescript
import { createArchiveFromZipJs } from "@prose-reader/archive-reader/archives/createArchiveFromZipJs"
import { BlobReader, ZipReader } from "@zip.js/zip.js"

const blob = await (await fetch("book.epub")).blob()
const zipReader = new ZipReader(new BlobReader(blob))
const archive = await createArchiveFromZipJs(zipReader, { name: "book.epub" })
```

### From unzipper (node)

```typescript
import { createArchiveFromUnzipper } from "@prose-reader/archive-reader/archives/createArchiveFromUnzipper"
import unzipper from "unzipper"

const directory = await unzipper.Open.file("book.cbz")
const archive = await createArchiveFromUnzipper(directory, { name: "book.cbz" })
```

### From a RAR/CBR archive (node-unrar-js) { #from-a-rar-cbr-archive-node-unrar-js }

```typescript
import { createArchiveFromNodeUnrarJs } from "@prose-reader/archive-reader/archives/createArchiveFromNodeUnrarJs"
import { createExtractorFromData } from "node-unrar-js"

const extractor = await createExtractorFromData({ data: rarArrayBuffer })
const archive = await createArchiveFromNodeUnrarJs(extractor, { name: "book.cbr" })
```

### From a Kindle .mobi book { #from-a-kindle-mobi-book }

The archive holds the files of an EPUB, converted from the book when the reader reads them. A book with DRM rejects with a `MobiError`, which the subpath exports (its reasons are listed in [MOBI to EPUB](/mobi-to-epub#errors)).

```typescript
import {
  createArchiveFromMobi,
  MobiError,
} from "@prose-reader/archive-reader/archives/createArchiveFromMobi"

const file = await (await fetch("book.mobi")).blob()

try {
  const archive = await createArchiveFromMobi(file, { name: "book.mobi" })
  // Give the archive to the streamer.
} catch (error) {
  if (error instanceof MobiError && error.reason === "drm") {
    // Tell the user that the book is protected.
  }
}
```

It also takes the `htmlToXhtml` option of [`openMobi`](/mobi-to-epub#strict-xhtml), and a [`RandomAccessReader`](/mobi-to-epub#reading-from-another-source) in place of the `Blob`. The archive calls the `close` of a reader that has one, such as one that closes a file handle, when it closes or when the book is refused.

### From plain text

```typescript
import { createArchiveFromText } from "@prose-reader/archive-reader"

const archive = await createArchiveFromText("Hello world", { direction: "ltr" })
```

### From a list of image URLs

```typescript
import { createArchiveFromUrls } from "@prose-reader/archive-reader"

const archive = await createArchiveFromUrls(
  ["https://cdn.example.com/page-1.jpg", "https://cdn.example.com/page-2.jpg"],
  // a list of urls is no file: say what it stands for, here a comic
  { encodingFormat: "application/vnd.comicbook+zip" },
)
```

## Helpers

When you build records yourself (for a custom source), use the accessor factories so every record exposes both `blob()` and `arrayBuffer()` consistently:

```typescript
import {
  arrayBufferFileAccessors,
  blobFileAccessors,
} from "@prose-reader/archive-reader"

// Blob-native source (the factory derives arrayBuffer from blob)
blobFileAccessors(async () => new Blob([bytes]))

// Binary-native source (the factory derives blob from the array buffer)
arrayBufferFileAccessors(async () => bytes, "image/jpeg")
```

## Resolving a publication

`resolveArchive(archive, options?)` turns a container into a single resolved, enriched, **plain-JSON** entity — everything a reading or library app needs, with no archive handle attached (structured-clone-able, persistable, cacheable):

```typescript
import { resolveArchive } from "@prose-reader/archive-reader"

const resolved = await resolveArchive(archive)
// {
//   version: 5,
//   mediaType: "application/vnd.comicbook+zip",
//   metadata: { titles?, cover?, numberOfPages?, contributors, renditionLayout, belongsTo, … },
//   readingOrder: [{ uri, containerHref?, id?, mediaType?, size?, renditionLayout?, progressionWeight, … }],
//   toc: [{ title, path, containerHref, contents }],
//   unreadableSources: [],
// }
```

Everything is **container-relative** (reading-order `uri`s, toc `containerHref`s): the entity carries no serving concern, consumers rebase into their own space. A reading-order or cover `uri` is the `uri` of the record itself, which `getArchiveFileRecordByUri` finds: the href a package document escapes, `Text/Chapter%201.xhtml`, is the record `Text/Chapter 1.xhtml`. A `containerHref`, on a toc entry or on a reading-order item a package document references, stays the reference the book makes, rebased onto the container and still escaped, to join onto a base URL: the book's own navigation and links reference the resource the same way. Rebasing resolves the `.` and `..` segments of its path as a browser does, escaped dots (`%2E%2E`) included and its query and fragment left as written, so a toc entry names its chapter as the reading order does wherever the toc document sits, and a `..` past the root of the container stays in it.

`toContainerUri(href, basePath)` and `toContainerHref(href, basePath)` resolve any other reference the book makes the same way, from the folder of the document making it: to the `uri` of the record it names, and to its `containerHref`. Given the `basePath` that `readArchiveOpf` returns, they resolve the `href` of any item of the package document's manifest, as `generateManifestFromArchive` does for the manifest's `items`.

`mediaType` is the media type of the file the book was opened from: the archive's `encodingFormat` as declared (in lower case, parameters dropped, so an alias such as `application/x-cbz` stays one), else what its `filename`'s extension registers (`.epub`, `.pdf`, `.cbz`, `.cbr`, `.cbt`, `.cb7`, `.zip`, `.rar`, `.tar`, `.txt`), read after the name's last dot, so `Batman #12.cbz` is a CBZ, else `application/epub+zip` for a container holding `META-INF/container.xml`, which every EPUB has, else `application/octet-stream`, the type of data of an unknown type. A package document alone does not make an EPUB. Give the archive its `filename` or `encodingFormat` when you create it, so that it tells.

A declared type that names no book format gives way to the extension and the container: `application/octet-stream` or `binary/octet-stream`, which a server declares for a file it has no type for (GitHub serves every binary file that way), and a bare archive format such as `application/zip` or `application/vnd.rar`, which an EPUB or a comic also is. So a `Blob` fetched from such a server can pass its `type` as the `encodingFormat`. A declared archive format still stands when neither the extension nor the container tells.

`isUntypedContentType(contentType)`, from `@prose-reader/shared`, finds a content type that says nothing of its bytes. Use it, for example, to decide whether a download may be a book before you open it. It is `true` for `application/octet-stream` and `binary/octet-stream`, whatever their case and parameters, and for a content type that names no media type, such as an empty `Blob.type`.

```typescript
import { isUntypedContentType } from "@prose-reader/shared"

isUntypedContentType("binary/octet-stream") // true
isUntypedContentType("") // true
isUntypedContentType("application/epub+zip") // false
```

### Projection tokens & cost classes { #projection-tokens-and-cost-classes }

`include` picks which parts to resolve and return — the tokens are simply the result keys, and they follow I/O cost classes:

| Token | Cost |
| --- | --- |
| `metadata` | sidecar XML reads (OPF, ComicInfo.xml, Apple/Kobo display options) — cheap. Also derives `cover` and the counted `numberOfPages`, which for a package-less container costs an in-memory reading-order scan |
| `readingOrder` | the OPF read at most — cheap |
| `toc` | one nav or NCX document read+parse on top — medium |
| `sources` | same reads as `metadata` — the verbatim parser outputs, for provenance and single-format needs |
| `version`, `mediaType`, `unreadableSources` | free, always present |

The default is `["metadata", "readingOrder", "toc"]`: **the default costs O(sidecar files); anything that reads the whole book is opt-in.** `sources` is deliberately not in the default set — it roughly doubles the persisted entity.

```typescript
// library-shelf scan: metadata only, skip the toc read
const { metadata } = await resolveArchive(archive, { include: ["metadata"] })

// provenance included
const resolved = await resolveArchive(archive, {
  include: ["metadata", "readingOrder", "toc", "sources"],
})
```

### Effort modifiers

`layoutScan` (default `false`) does not change the return type — it changes how hard the resolver works: it reads and XML-parses **every** reading-order document to apply the industry viewport heuristic (an explicitly-reflowable publication whose spine documents all declare `head > meta[name=viewport]` is promoted to `pre-paginated`, metadata and per-item). The refinement is merged into the result inside the resolver; you never re-implement the merge. The streamer's `generateManifestFromArchive` enables it.

### Metadata, sources & error policy { #metadata-sources-and-error-policy }

`metadata` is the cross-format union vocabulary — see [Resolved metadata](/archive-reader/resolved-metadata) for the vocabulary, the per-format mapping tables and the precedence rules. `sources` carries the verbatim parser outputs (`opf` with its `basePath`, `comicInfo`, `apple`, `kobo`); everything in `sources` is also represented, normalized, in `metadata`. Per-source parse failures are swallowed (logged via the debug `Report`): a malformed source — a sidecar or the package document (OPF) itself — never fails the resolve. A book whose OPF won't parse still resolves: it simply doesn't contribute to `metadata`/`toc`, and the reading order degrades to the archive's file listing (see [Resolving the reading order](#resolving-the-reading-order)).

`unreadableSources` is the trace those swallowed failures leave — the sources the container **carries** but that yielded no parsed value:

```typescript
const { metadata, unreadableSources } = await resolveArchive(archive)

// declared yet broken: refuse the publication rather than present an empty book
if (unreadableSources.includes("opf")) {
  throw new Error("Archive carries an OPF package document it cannot parse")
}
```

It is always present (empty when every carried source parsed) whatever the projection, so rejecting a corrupt publication costs neither the `sources` payload nor a container-format probe of your own: `sources.opf === undefined` cannot tell a broken package document from a container that has none (a CBZ), and testing the archive records yourself (`isArchiveEpub`) re-derives what the resolver already knows. Its entries are the `sources` keys (`ResolvedArchiveSourceKind`), but the two fields stay separate on purpose: `sources` holds what parsed, `unreadableSources` holds what didn't.

A source counts as unreadable when its document is there and reading or parsing it produced nothing. A projection that reads nothing from the book (`include: ["version"]`) reports nothing.

:::note
This is the metadata the file carries. For the metadata online catalogs hold about it, [metadata-fetcher](/metadata-fetcher) takes the resolved entity straight in and returns the same `ResolvedMetadata` vocabulary back.
:::

## Reading embedded metadata

:::note
This is the advanced layer underneath `resolveArchive` — reach for it when you need one specific source rather than the whole resolved entity.
:::

Books embed metadata in format-specific documents: the EPUB package document (OPF), a `ComicInfo.xml` sidecar in comic archives, Apple/Kobo display-options XML in EPUBs from those stores. Each source has a `readArchive*` helper that discovers, reads and parses the document in one call, returning `undefined` when the archive doesn't carry that source:

```typescript
import {
  readArchiveOpf, // → { opf: OpfMetadata, basePath } | undefined
  readArchiveComicInfo, // → ComicInfo | undefined
  readArchiveApple, // → AppleMetadata | undefined
  readArchiveKobo, // → KoboMetadata | undefined
} from "@prose-reader/archive-reader"

const comicInfo = await readArchiveComicInfo(archive)
```

The package document is the one `META-INF/container.xml` lists first: an EPUB lists one per rendition, and the first is the default rendition (EPUB 3.3, "Container file"). A listed one the archive does not hold is passed over. An archive without a container file, or one whose container file lists nothing it holds, reads its first `.opf` record instead. `readArchiveOpf` returns it parsed, with `basePath`, the folder its hrefs are relative to.

The parsed objects mirror their source document (`ComicInfo.Writer`, `OpfMetadata.spineRows`, …) and carry a `kind` discriminator. `resolveArchiveMetadata` normalizes a single one of them into the [`ResolvedMetadata`](/archive-reader/resolved-metadata) vocabulary, and `resolveMetadata` merges several with the documented precedence:

```typescript
import { resolveArchiveMetadata } from "@prose-reader/archive-reader"

if (comicInfo) {
  const { titles, contributors, readingDirection } =
    resolveArchiveMetadata(comicInfo)
}
```

:::note
`resolveArchiveMetadata` and `resolveMetadata` see only parsed source documents, so they never populate the container-derived fields — `metadata.cover` and the counted `numberOfPages` fallback. Those need the file listing and come from `resolveArchive` (or `resolveArchiveCover`).
:::

Malformed documents throw from the single-file readers (`readArchiveComicInfo`, `readArchiveApple`, `readArchiveOpf`) so you decide how lenient to be; `readArchiveKobo` merges every matching sidecar and skips unparseable ones. The lower-level pieces (`parseOpf`, `parseComicInfo`, `getArchiveOpfRecord`, which finds the package document without parsing it, `getArchiveHasComicInfo`, …) stay exported for advanced use.

## Resolving the reading order

`resolveArchiveReadingOrder(archive, options?)` is the standalone building block behind `resolveArchive`'s `readingOrder` token: the reading order of the [archive structure](#giving-the-structure-of-the-book) when the creator gives one, else the OPF spine when a usable package document exists (container-relative `uri`s, per-itemref layout hints, size-proportional `progressionWeight`), the archive's files otherwise — including when the package document is missing or unparseable — sorted by path with numbers as numbers, so `page2.jpg` comes before `page10.jpg` whatever order the archive stores them in (sidecars like `ComicInfo.xml`/display-options and OS litter like `Thumbs.db` excluded, equal weights, discrete media marked `pre-paginated`). It always returns an array; a malformed OPF is treated as no OPF rather than throwing. Pass `{ opf }` to skip the internal OPF lookup.

## Using the fallback of a file

A book can hold a file that some browsers cannot show, such as a TIFF image, with a [manifest fallback](https://www.w3.org/TR/epub-33/#sec-manifest-fallbacks) to use in its place. `resolveArchive` already uses the fallbacks in the reading order, the table of contents and the cover, and the [streamer](/learn/streamer) serves them. If you serve the files of a book yourself, `resolveManifestFallbacks` gives the item to serve for each file to replace:

```typescript
import {
  readArchiveOpf,
  resolveManifestFallbacks,
} from "@prose-reader/archive-reader"

const archiveOpf = await readArchiveOpf(archive)
const fallback =
  archiveOpf && resolveManifestFallbacks(archiveOpf).get("OEBPS/star.psd")
// { id: "star-png", href: "star.png", mediaType: "image/png" } | undefined
```

## Restoring an obfuscated font

A book can [obfuscate its fonts](https://www.w3.org/TR/epub-33/#sec-font-obfuscation), as Adobe InDesign does, and no browser can use them as they are. The [streamer](/learn/streamer) serves them restored. If you serve the files of a book yourself, `readObfuscatedFont` gives the restored font, or `undefined` for any other file:

```typescript
import {
  getArchiveFileRecordByUri,
  readObfuscatedFont,
} from "@prose-reader/archive-reader"

const body =
  (await readObfuscatedFont(archive, uri)) ??
  (await getArchiveFileRecordByUri(archive, uri)?.blob())
```

## Resolving the cover

`resolveArchiveCover(archive, options?)` is the standalone building block behind `metadata.cover`: the OPF-declared cover image rebased to a container-relative `uri` (`confidence: "derived"`), else the first image of the reading order for image-content containers — comics, image archives, `createArchiveFromUrls` lists (`confidence: "assumed"`). It returns `undefined` when no cover is derivable: an authored reflowable EPUB (text spine, so an interior illustration is never promoted) or an audiobook/video archive has none.

```typescript
import { resolveArchiveCover } from "@prose-reader/archive-reader"

const cover = await resolveArchiveCover(archive)
// { uri: "OEBPS/cover.jpg", mediaType: "image/jpeg", confidence: "derived" } | undefined
```

Pass `{ opf }` and/or `{ readingOrder }` (already-resolved parts) to skip the internal lookups — `resolveArchive` threads both in.

## Resolving a table of contents

`resolveArchiveToc(archive, options?)` resolves the archive's table of contents into a generic, container-relative JSON structure — no XML, no format-specific handling on your side, and no streamer required (a bookshelf app can show a book's TOC straight from the archive):

```typescript
import { resolveArchiveToc } from "@prose-reader/archive-reader"

const toc = await resolveArchiveToc(archive)
// [{ title: "Chapter 1", path: "OEBPS/ch01.xhtml", containerHref: "OEBPS/ch01.xhtml", contents: [...] }, ...]
```

```typescript
type ArchiveTocItem = {
  title: string
  /** The link as the source escapes it (may carry a `#fragment`), rebased onto the container, or the raw record `uri` for folder-derived TOCs. */
  path: string
  /** URI reference in the container's coordinate space (no serving base baked in), safe to join onto a base URL. Empty when the entry has no target. */
  containerHref: string
  contents: ArchiveTocItem[]
}
```

Strategies are tried in order:

1. The table of contents of the [archive structure](#giving-the-structure-of-the-book)
1. **EPUB nav document** (manifest item with `properties="nav"`)
1. **NCX** (`spine@toc` idref)
1. EPUB-like containers with neither resolve to an **explicit empty TOC** — the folder layout of an EPUB zip is not a meaningful TOC.
1. Anything else falls back to the **folder hierarchy** (e.g. a CBZ with one folder per chapter), or `undefined` when the archive is flat.

Entries carry no serving concern: `containerHref` lives in the container's coordinate space, and consumers rebase it into their own serving space by joining it onto a base URL (`generateManifestFromArchive` does exactly that to produce `manifest.nav.toc`). Pass `{ opf }` (an already parsed `readArchiveOpf` result) to skip the internal OPF lookup.

## Writing a custom source

If none of the creators fit, build records and hand them to `createArchive` so the `recordsByUri` index is derived for you:

```typescript
import { blobFileAccessors, createArchive } from "@prose-reader/archive-reader"

const archive = createArchive({
  filename: "custom.cbz",
  records: pages.map((page) => ({
    dir: false,
    basename: page.name,
    uri: page.name,
    size: page.blob.size,
    encodingFormat: page.blob.type,
    ...blobFileAccessors(async () => page.blob),
  })),
  close: () => Promise.resolve(),
})
```

### Giving the structure of the book

`resolveArchive` reads the structure of a book from its package document, or guesses it from the records: the files in path order, images pre-paginated, the folders as the table of contents. When the source knows better, such as the order of a list or the outline of a PDF, the creator gives it as `structure`, and `resolveArchive` takes it over what it would read or guess:

```typescript
const archive = createArchive({
  records,
  structure: {
    // the content records, in reading order; each `id` names the item in the
    // manifest and in the cfis of its positions, so keep it stable
    readingOrder: [
      { uri: "chapter-1.txt", id: "chapter-1" },
      { uri: "chapter-2.txt", id: "chapter-2" },
    ],
    renditionLayout: "reflowable",
    readingDirection: "rtl",
    toc: [
      {
        title: "Chapter 2",
        path: "chapter-2.txt",
        containerHref: "chapter-2.txt",
        contents: [],
      },
    ],
  },
  close: () => Promise.resolve(),
})
```

Every field but `readingOrder` is optional: what the structure leaves out, `resolveArchive` reads from the records as usual. The `ArchiveStructure` type documents each field.
