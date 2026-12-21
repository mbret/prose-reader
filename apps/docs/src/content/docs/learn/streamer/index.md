---
title: "Streamer"
description: "@prose-reader/streamer turns a book archive into the manifest a reader opens and serves the resources it requests, in the browser, on Node or in React Native."
---

This package is a ready to use javascript streamer. It is by design environment agnostic in order to be compatible with the browser, node or React Native (to only cite a few).

The streamer consumes archives — it generates manifests and serves resources from them. Reading, parsing and resolving the archives themselves (the `Archive` type, the `createArchiveFrom*` creators, `resolveArchive`) is owned by [`@prose-reader/archive-reader`](/archive-reader). [From a book file to the reader](/learn/from-file-to-reader) shows how the two fit together.

## Installation

<!-- npm-readme: @prose-reader/streamer install -->
```bash
npm install @prose-reader/streamer @prose-reader/archive-reader rxjs jszip
```

`rxjs` is a peer dependency. `jszip` is the library of the archive creator that the example below uses: install the one of the creator you use, see [Creators](/archive-reader#creators).

## Usage

A `Streamer` gets the archive of a book when it needs it, and answers with HTTP responses: the manifest that a reader opens, and each resource that the manifest lists.

<!-- npm-readme: @prose-reader/streamer usage -->
```typescript
import { createArchiveFromJszip } from "@prose-reader/archive-reader/archives/createArchiveFromJszip"
import { Streamer } from "@prose-reader/streamer"
import JSZip from "jszip"

const streamer = new Streamer({
  getArchive: async () => {
    const zip = await JSZip.loadAsync(await (await fetch("book.epub")).blob())

    return createArchiveFromJszip(zip, { name: "book.epub" })
  },
})

const manifest = await streamer.fetchManifest().then((response) => response.json())
const resourceResponse = await streamer.fetchResource({
  resourcePath: manifest.spineItems[0].href,
})
```

Run it where your book is served from: in the page, in a [service worker](/learn/streamer/service-worker), on a [Node](/learn/streamer/node) server or in a [React Native](/learn/streamer/react-native) app. The [API reference](/learn/streamer/api-reference) lists every export.
