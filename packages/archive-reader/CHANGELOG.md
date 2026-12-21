# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

* **archive-reader:** `createArchiveFromText` no longer gives its archive a
  package document or the filename `content.txt`. Its mime type defaults to
  `text/plain` whatever options are given.
* **enhancer-pdf:** a PDF archive holds only its page records. Its
  manifest takes the filename as title, has renditionSpread auto and no
  renditionFlow, and lists no navigation document in its items.
* **archive-reader:** a url archive holds no package document. Its manifest
  has renditionSpread auto, no renditionFlow when it is pre-paginated,
  and items without a media type.

### Features

* **archive-reader:** a list of urls gives its structure instead of a package document ([56384f7](https://github.com/mbret/prose-reader/commit/56384f7c1dadaeb33426f65fd00c99f1f537cb71))
* **archive-reader:** let the creator of an archive give the structure of the book ([ed8861c](https://github.com/mbret/prose-reader/commit/ed8861cb2258bdbb95be838f7865773b7ad54bdf))
* **archive-reader:** open Kindle .mobi books ([ff70792](https://github.com/mbret/prose-reader/commit/ff7079214b0e9413fb328890a43e7fdfadfb41cf))
* **archive-reader:** weigh the chapters of a MOBI book by their size ([82f8303](https://github.com/mbret/prose-reader/commit/82f83031ffea978501f4e44fbb5e384bfced4bc9))
* **enhancer-pdf:** a PDF archive gives its structure instead of a package document ([e7bd6d3](https://github.com/mbret/prose-reader/commit/e7bd6d3469207956d1d233122cb892184a3c6e7f))

### Bug Fixes

* **archive-reader:** keep what the records say when the structure leaves it out ([ac48a7c](https://github.com/mbret/prose-reader/commit/ac48a7c5f1b150b456abbd47c8925e1b58221555))


## [52.0.0](https://github.com/mbret/prose-reader/compare/v51.0.0...v52.0.0) (2026-12-21)

**Note:** Version bump only for package @prose-reader/archive-reader





## [51.0.0](https://github.com/mbret/prose-reader/compare/v50.1.0...v51.0.0) (2026-12-18)

### ⚠ BREAKING CHANGES

* **archive-reader:** remove the orderByAlpha option of the creators

### Features

* **archive-reader:** read the pages of a book without an OPF in name order ([d8ab042](https://github.com/mbret/prose-reader/commit/d8ab0426295e509471267a3cad410a152af3a8ee))

### Code Refactoring

* **archive-reader:** remove the orderByAlpha option of the creators ([f211b24](https://github.com/mbret/prose-reader/commit/f211b242b67958abd7640ba1ef0a2ea5c685163e))


## [50.1.0](https://github.com/mbret/prose-reader/compare/v50.0.0...v50.1.0) (2026-12-18)

### Features

* **archive-reader:** keep a collection position as the source writes it ([5299853](https://github.com/mbret/prose-reader/commit/52998537d3bfcc2d8c1a1af251760aa6d014ece2))


## [50.0.0](https://github.com/mbret/prose-reader/compare/v49.4.0...v50.0.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/archive-reader





## [49.4.0](https://github.com/mbret/prose-reader/compare/v49.3.0...v49.4.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/archive-reader





## [49.2.0](https://github.com/mbret/prose-reader/compare/v49.1.0...v49.2.0) (2026-12-17)

**Note:** Version bump only for package @prose-reader/archive-reader





## [49.0.0](https://github.com/mbret/prose-reader/compare/v48.0.0...v49.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/archive-reader





## [48.0.0](https://github.com/mbret/prose-reader/compare/v47.0.1...v48.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/archive-reader





## [47.0.0](https://github.com/mbret/prose-reader/compare/v46.1.0...v47.0.0) (2026-11-22)

**Note:** Version bump only for package @prose-reader/archive-reader





## [46.0.0](https://github.com/mbret/prose-reader/compare/v45.0.0...v46.0.0) (2026-11-21)

### ⚠ BREAKING CHANGES

* every `@prose-reader/*` package is published as an ES module only. The CommonJS builds (`dist/**/*.cjs`) are removed, and every package declares `engines.node >=22.12`.

  - With `import` or a bundler, Metro included, no change is necessary.
  - On Node.js 22.12 or later, `require()` loads the ES module build.
  - On an older Node.js, use `await import()`, or convert the file to an ES module.
  - In TypeScript, an ES module file resolves the types from TypeScript 5.0, with `bundler`, `node16` or `nodenext` resolution. A CommonJS file needs `"module": "nodenext"` and TypeScript 5.8 or later. Under `node16`, use `await import()`, or convert the file to an ES module.
  - If a test runner loads modules with its own CommonJS loader, for example Jest without ES module support, transform `@prose-reader/*` or enable ES module support in the runner.
  - The `module` field, and the `react-native` field of `@prose-reader/react-native`, are removed. Both named the same file as `main`, which tools read instead.

### Bug Fixes

* ship ES modules only, and check every published package's types ([88122a6](https://github.com/mbret/prose-reader/commit/88122a6393a41e8b55b775c5507443a0c0ca72e7))


## [45.0.0](https://github.com/mbret/prose-reader/compare/v44.0.0...v45.0.0) (2026-11-16)

### ⚠ BREAKING CHANGES

* **shared:** `getUrlExtension` is no longer exported from
  @prose-reader/shared: use `getUriExtension` for a file name or an
  archive path. `detectMimeTypeFromName` keeps a `#` or a `?` in the name:
  use `detectMimeTypeFromUrl` for a url.

### Bug Fixes

* **shared:** read the extension of a file name after its last dot ([7752912](https://github.com/mbret/prose-reader/commit/7752912da29e474f9367b9f799087cdb4a58e6a6)), closes [#665](https://github.com/mbret/prose-reader/issues/665), references [#12](https://github.com/mbret/prose-reader/issues/12) [#12](https://github.com/mbret/prose-reader/issues/12)


## [44.0.0](https://github.com/mbret/prose-reader/compare/v43.0.0...v44.0.0) (2026-11-14)

### ⚠ BREAKING CHANGES

* **deps:** @prose-reader/react-reader needs reactjrx 6: its
  reactjrx peer is `6.x`. @prose-reader/react-native needs Expo SDK 58:
  its expo-file-system peer is `^58.0.0`.

### Build System

* **deps:** upgrade reactjrx to 6, Expo to SDK 58 and the other dependencies ([8b41a66](https://github.com/mbret/prose-reader/commit/8b41a66f69c7d78924eea0ff8bf199a009ad3a47))


## [43.0.0](https://github.com/mbret/prose-reader/compare/v42.0.0...v43.0.0) (2026-11-11)

**Note:** Version bump only for package @prose-reader/archive-reader





## [42.0.0](https://github.com/mbret/prose-reader/compare/v41.0.0...v42.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/archive-reader





## [41.0.0](https://github.com/mbret/prose-reader/compare/v40.0.0...v41.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/archive-reader





## [40.0.0](https://github.com/mbret/prose-reader/compare/v39.0.0...v40.0.0) (2026-11-05)

**Note:** Version bump only for package @prose-reader/archive-reader





## [39.0.0](https://github.com/mbret/prose-reader/compare/v38.0.1...v39.0.0) (2026-11-04)

**Note:** Version bump only for package @prose-reader/archive-reader





## [38.0.1](https://github.com/mbret/prose-reader/compare/v38.0.0...v38.0.1) (2026-11-03)

**Note:** Version bump only for package @prose-reader/archive-reader





## [38.0.0](https://github.com/mbret/prose-reader/compare/v37.0.0...v38.0.0) (2026-11-02)

**Note:** Version bump only for package @prose-reader/archive-reader





## [37.0.0](https://github.com/mbret/prose-reader/compare/v36.0.0...v37.0.0) (2026-11-02)

### Features

* **archive-reader:** read a UUID in any spelling, and parse a URN ([7153d5d](https://github.com/mbret/prose-reader/commit/7153d5daf56a862071b5e8621ed466c97d8db461))


## [36.0.0](https://github.com/mbret/prose-reader/compare/v35.0.1...v36.0.0) (2026-10-29)

### ⚠ BREAKING CHANGES

* **archive-reader:** `KnownMetadataIdentifierScheme` and
  `InferredIdentifierScheme` gain `UUID` and `URN`; an exhaustive switch
  over either must handle them. An untyped `urn:uuid:` or bare UUID now
  resolves to `UUID` rather than `Unknown` (or, for some, `ISBN` or
  `GTIN`), any other untyped URN to `URN`, and `urn:isbn:` to `ISBN`
  when its value is a valid ISBN, `URN` otherwise.

### Bug Fixes

* **archive-reader:** infer a URN's scheme only from a URN RFC 8141 allows ([767a524](https://github.com/mbret/prose-reader/commit/767a524f43636718fe56c977a0a7af13893073af))
* **archive-reader:** read URN and UUID identifiers by their namespace ([965a755](https://github.com/mbret/prose-reader/commit/965a755004bf0ea599365a1456db03cdf6ed49bd))


## [35.0.0](https://github.com/mbret/prose-reader/compare/v34.0.0...v35.0.0) (2026-10-28)

**Note:** Version bump only for package @prose-reader/archive-reader





## [34.0.0](https://github.com/mbret/prose-reader/compare/v33.0.0...v34.0.0) (2026-10-24)

**Note:** Version bump only for package @prose-reader/archive-reader





## [33.0.0](https://github.com/mbret/prose-reader/compare/v32.0.0...v33.0.0) (2026-10-23)

**Note:** Version bump only for package @prose-reader/archive-reader





## [32.0.0](https://github.com/mbret/prose-reader/compare/v31.0.0...v32.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/archive-reader





## [31.0.0](https://github.com/mbret/prose-reader/compare/v30.3.0...v31.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/archive-reader





## [30.2.0](https://github.com/mbret/prose-reader/compare/v30.1.2...v30.2.0) (2026-10-20)

**Note:** Version bump only for package @prose-reader/archive-reader





## [30.0.0](https://github.com/mbret/prose-reader/compare/v29.0.0...v30.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/archive-reader





## [29.0.0](https://github.com/mbret/prose-reader/compare/v28.2.0...v29.0.0) (2026-10-19)

### ⚠ BREAKING CHANGES

* **archive-reader:** `getArchiveOpfInfo(archive)`, which returned the first
  `.opf` record as `{ data, basePath }`, is replaced by the asynchronous
  `getArchiveOpfRecord(archive)`, which returns the record of the package
  document the container file lists. `readArchiveOpf(archive)` still
  gives the parsed package document with its `basePath`.

### Bug Fixes

* **archive-reader:** leave out a container file's elements of other namespaces ([ddd22c4](https://github.com/mbret/prose-reader/commit/ddd22c47819e6280d3289ae9466824b659fc6142))
* **archive-reader:** read the package document the container file lists ([1c7145a](https://github.com/mbret/prose-reader/commit/1c7145aeee46b978e80b9e0216372e9732e94b35))


## [28.1.0](https://github.com/mbret/prose-reader/compare/v28.0.0...v28.1.0) (2026-10-19)

### Features

* **archive-reader:** export the resolution of a book's references ([6526b47](https://github.com/mbret/prose-reader/commit/6526b47fc05ad5432ed2af2d66cac5aaa03ec3e9))


## [28.0.0](https://github.com/mbret/prose-reader/compare/v27.0.0...v28.0.0) (2026-10-19)

### ⚠ BREAKING CHANGES

* **archive-reader:** `getSpineItemFilesFromArchive` is removed from
  `@prose-reader/archive-reader`. Resolve the reading order with
  `resolveArchiveReadingOrder(archive)` and find each item's record with
  `getArchiveFileRecordByUri(archive, item.uri)`.

### Bug Fixes

* **archive-reader:** find the nav document and the NCX by their record ([cbb391b](https://github.com/mbret/prose-reader/commit/cbb391b2edf2dcc7a816af6429f18d48827bfe3a))
* **archive-reader:** keep a reference's query and fragment out of its path ([939001f](https://github.com/mbret/prose-reader/commit/939001f92a7339f4775771ea2cca1ebed0c4f209))
* **archive-reader:** resolve escaped dot segments as a browser does ([07b9cd6](https://github.com/mbret/prose-reader/commit/07b9cd6d09970b20b5227d68a089e9c67296fdd2))
* **archive-reader:** resolve the dot segments of toc links ([7dbdae7](https://github.com/mbret/prose-reader/commit/7dbdae71229748c77cd40adb398ee84afd11ed47))

### Code Refactoring

* **archive-reader:** remove getSpineItemFilesFromArchive ([a21d1fe](https://github.com/mbret/prose-reader/commit/a21d1fe0bbeff2528874250b3b7bae0234fa18ac))


## [27.0.0](https://github.com/mbret/prose-reader/compare/v26.0.0...v27.0.0) (2026-10-19)

### Bug Fixes

* **archive-reader:** resolve an escaped href to the record it names ([36886cf](https://github.com/mbret/prose-reader/commit/36886cf05007bcb816ed35139f58c172c3f04d61))


## [26.0.0](https://github.com/mbret/prose-reader/compare/v25.1.0...v26.0.0) (2026-10-19)

### Features

* **archive-reader:** resolve the media type of the book file ([cfd4a08](https://github.com/mbret/prose-reader/commit/cfd4a08e56a06633c4cc2d97c5f427be39c4a7f8))


## [25.1.0](https://github.com/mbret/prose-reader/compare/v25.0.1...v25.1.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/archive-reader





## [25.0.0](https://github.com/mbret/prose-reader/compare/v24.0.0...v25.0.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/archive-reader





## [24.0.0](https://github.com/mbret/prose-reader/compare/v23.0.0...v24.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/archive-reader





## [23.0.0](https://github.com/mbret/prose-reader/compare/v22.0.2...v23.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/archive-reader





## [22.0.0](https://github.com/mbret/prose-reader/compare/v21.0.2...v22.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/archive-reader





## [21.0.0](https://github.com/mbret/prose-reader/compare/v20.0.1...v21.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/archive-reader





## [20.0.0](https://github.com/mbret/prose-reader/compare/v19.0.0...v20.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/archive-reader





## [19.0.0](https://github.com/mbret/prose-reader/compare/v18.0.0...v19.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/archive-reader





## [18.0.0](https://github.com/mbret/prose-reader/compare/v17.0.4...v18.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/archive-reader





## [17.0.2](https://github.com/mbret/prose-reader/compare/v17.0.1...v17.0.2) (2026-09-26)

**Note:** Version bump only for package @prose-reader/archive-reader





## [17.0.0](https://github.com/mbret/prose-reader/compare/v16.0.1...v17.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/archive-reader





## [16.0.0](https://github.com/mbret/prose-reader/compare/v15.0.1...v16.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/archive-reader





## [15.0.0](https://github.com/mbret/prose-reader/compare/v14.1.0...v15.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/archive-reader





## [14.0.0](https://github.com/mbret/prose-reader/compare/v13.0.5...v14.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/archive-reader





## [13.0.0](https://github.com/mbret/prose-reader/compare/v12.0.0...v13.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/archive-reader





## [12.0.0](https://github.com/mbret/prose-reader/compare/v11.0.0...v12.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/archive-reader





## [11.0.0](https://github.com/mbret/prose-reader/compare/v10.0.0...v11.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/archive-reader





## [10.0.0](https://github.com/mbret/prose-reader/compare/v9.0.0...v10.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/archive-reader





## [9.0.0](https://github.com/mbret/prose-reader/compare/v8.0.1...v9.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/archive-reader





## [8.0.0](https://github.com/mbret/prose-reader/compare/v7.0.4...v8.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/archive-reader





## [7.0.0](https://github.com/mbret/prose-reader/compare/v6.0.0...v7.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/archive-reader





## [6.0.0](https://github.com/mbret/prose-reader/compare/v5.0.0...v6.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/archive-reader





## [5.0.0](https://github.com/mbret/prose-reader/compare/v4.0.2...v5.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/archive-reader





## [4.0.1](https://github.com/mbret/prose-reader/compare/v4.0.0...v4.0.1) (2026-09-23)

**Note:** Version bump only for package @prose-reader/archive-reader





## [4.0.0](https://github.com/mbret/prose-reader/compare/v3.0.0...v4.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/archive-reader





## [3.0.0](https://github.com/mbret/prose-reader/compare/v2.0.3...v3.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/archive-reader





## [2.0.3](https://github.com/mbret/prose-reader/compare/v2.0.2...v2.0.3) (2026-09-22)

**Note:** Version bump only for package @prose-reader/archive-reader





## [2.0.0](https://github.com/mbret/prose-reader/compare/v1.374.2...v2.0.0) (2026-09-22)


### ⚠ BREAKING CHANGES

* **deps:** consumers reaching these packages through `require()`
now need Node >=22.12, where `require(esm)` landed unflagged. `import`
is unaffected on any Node that runs them, as is any bundler build.
Documented on the streamer's Node page.

### Features

* **deps:** upgrade xmldoc to 3.x ([#370](https://github.com/mbret/prose-reader/issues/370)) ([1d06cbe](https://github.com/mbret/prose-reader/commit/1d06cbe375e1a16f087e9a00d96a9767adec3e8d))
