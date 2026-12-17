---
title: "Streamer"
description: "@prose-reader/streamer turns a book archive into the manifest a reader opens and serves the resources it requests, in the browser, on Node or in React Native."
---

This package is a ready to use javascript streamer. It is by design environment agnostic in order to be compatible with the browser, node or React Native (to only cite a few).

The streamer consumes archives — it generates manifests and serves resources from them. Reading, parsing and resolving the archives themselves (the `Archive` type, the `createArchiveFrom*` creators, `resolveArchive`) is owned by [`@prose-reader/archive-reader`](/archive-reader).

## Installation

<!-- npm-readme: @prose-reader/streamer install -->
```bash
npm install @prose-reader/streamer @prose-reader/archive-reader rxjs
```

`rxjs` is a peer dependency. The example below reads the book with `createArchiveFromZip`, which needs no other library. Another archive creator may need the library it wraps: see [Creators](/archive-reader#creators).

## Usage

A `Streamer` gets the archive of a book when it needs it, and answers with HTTP responses: the manifest that a reader opens, and each resource that the manifest lists.

<!-- npm-readme: @prose-reader/streamer usage -->
```typescript
import { createArchiveFromZip } from "@prose-reader/archive-reader"
import { Streamer } from "@prose-reader/streamer"

const streamer = new Streamer({
  getArchive: async () => {
    const response = await fetch("book.epub")

    return createArchiveFromZip(await response.blob(), { name: "book.epub" })
  },
})

const manifest = await streamer.fetchManifest().then((response) => response.json())
const resourceResponse = await streamer.fetchResource({
  resourcePath: manifest.spineItems[0].href,
})
```

To read a book in the page, `openBook` does this for the reader in one call: see [Streamer in your web app](/learn/streamer/web-dom). Run a `Streamer` where your book is served from: in the page, in a [service worker](/learn/streamer/service-worker), on a [Node](/learn/streamer/node) server or in a [React Native](/learn/streamer/react-native) app. The [API reference](/learn/streamer/api-reference) lists every export.
