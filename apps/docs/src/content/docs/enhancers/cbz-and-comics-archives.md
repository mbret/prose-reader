---
title: "CBZ & comics archives"
description: "Split two-page spreads into single pages, read manga right to left, and set up the streamer hooks and cbzEnhancer for CBZ and other comic archives."
---

`@prose-reader/cbz` extends some support related to comics archives (not just .cbz). If your reader is serving epub files you may skip this package as its purpose is to bridge the gap between a comics archive and epub compliances.

## Feature overview

* Page spread splitting

### Getting started

Install the CBZ package with its peer dependencies: the reader, the streamer, the archive reader, the CFI and shared packages, and `rxjs` for the reader.

<!-- npm-readme: @prose-reader/cbz install -->
```sh
npm install @prose-reader/cbz @prose-reader/core @prose-reader/streamer @prose-reader/archive-reader \
  @prose-reader/cfi @prose-reader/shared rxjs
```

Wrap the reader with `cbzEnhancer`:

<!-- npm-readme: @prose-reader/cbz usage -->
```ts
import { cbzEnhancer } from "@prose-reader/cbz"
import { createReader } from "@prose-reader/core"

export const createComicReader = cbzEnhancer(createReader)
```

Add the CBZ streamer hooks to the streamer that serves your archive resources:

<!-- npm-readme: @prose-reader/cbz usage -->
```ts
import { streamerHooks } from "@prose-reader/cbz"
import {
  ServiceWorkerStreamer,
} from "@prose-reader/streamer"

export const streamer = new ServiceWorkerStreamer({
  hooks: {
    // streamerHooks.manifest is an ordered array (reading-direction
    // detection, then the panorama split). If you merge in your own
    // manifest hooks, keep that relative order.
    manifest: streamerHooks.manifest,
    resource: streamerHooks.resource,
  },
  // ...
})
```

`streamerHooks` already matches the streamer's `hooks` shape, so if the CBZ hooks are the only ones you need you can pass it straight through as `hooks: streamerHooks`.

### Page spread splitting

When a CBZ image filename looks like a two-page spread, the manifest hook can replace that single image spine item with two virtual XHTML spine items. For left-to-right books, the left crop is exposed before the right crop. For right-to-left books, the order is reversed so manga-style navigation remains correct.

:::caution
`streamerHooks.manifest` includes `detectReadingDirectionManifest`, which runs before the split and defaults a CBZ archive to **right-to-left** (manga order) when nothing earlier decided a direction. An archive is a CBZ, per `isCbzArchive`, when its `filename` ends in `.cbz` or its `encodingFormat` is `application/vnd.comicbook+zip` or `application/x-cbz`. Pass them when you create the archive: `createArchiveFromJszip` and the other container creators take them as their `name` and `encodingFormat` options. Any other archive, a comic in a `.zip` included, falls back to the streamer's `ltr`.

The hook only fills an *undecided* `readingDirection`, so anything resolved upstream wins: the `Manga` field of `ComicInfo.xml`, which `@prose-reader/archive-reader` resolves (`YesAndRightToLeft` → `rtl`, `Yes` or `No` → `ltr`), or a custom manifest hook placed before it. To read a CBZ that declares nothing left to right, give it a `ComicInfo.xml` with `<Manga>No</Manga>`, or set `readingDirection: "ltr"` in a hook that runs before these.
:::

For example, `p006-007.jpg` can produce:

* a virtual XHTML item for page `006`;
* a virtual XHTML item for page `007`;
* CFI mappings that still point back to `p006-007.jpg` externally;
* the same `containerUri`, `p006-007.jpg`, on both, the record they show.

The generated XHTML references the original image and crops it with CSS. This keeps the archive unchanged while giving the reader separate page resources to layout and navigate. Additionally the generated CFI is valid for the archive and can be used in other readers.

### Detecting split pages at runtime

The enhancer exposes `reader.cbz.isPanoramaSpineItem` which tells whether a spine item is one of the two virtual pages produced by page spread splitting. This is useful to adapt your UI when the current page is half of a panorama (for example, suggesting a device rotation so the full spread becomes visible):

```ts
const spineItem = reader.book.spineItemsManager.get(0)

if (spineItem && reader.cbz.isPanoramaSpineItem(spineItem)) {
  // the page is one of the two halves of a split panorama
}
```
