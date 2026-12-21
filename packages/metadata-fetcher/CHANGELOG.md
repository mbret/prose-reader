# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [52.0.0](https://github.com/mbret/prose-reader/compare/v51.0.0...v52.0.0) (2026-12-21)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [51.0.0](https://github.com/mbret/prose-reader/compare/v50.1.0...v51.0.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [50.1.0](https://github.com/mbret/prose-reader/compare/v50.0.0...v50.1.0) (2026-12-18)

### Features

* **metadata-fetcher:** fetch the full Google Books record of the best match ([e026d17](https://github.com/mbret/prose-reader/commit/e026d17a24d587ddffaa9a43415d4f264f138bd7))


## [50.0.0](https://github.com/mbret/prose-reader/compare/v49.4.0...v50.0.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [49.4.0](https://github.com/mbret/prose-reader/compare/v49.3.0...v49.4.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [49.2.0](https://github.com/mbret/prose-reader/compare/v49.1.0...v49.2.0) (2026-12-17)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [49.0.0](https://github.com/mbret/prose-reader/compare/v48.0.0...v49.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [48.0.0](https://github.com/mbret/prose-reader/compare/v47.0.1...v48.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [47.0.0](https://github.com/mbret/prose-reader/compare/v46.1.0...v47.0.0) (2026-11-22)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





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

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [44.0.0](https://github.com/mbret/prose-reader/compare/v43.0.0...v44.0.0) (2026-11-14)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [43.0.0](https://github.com/mbret/prose-reader/compare/v42.0.0...v43.0.0) (2026-11-11)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [42.0.0](https://github.com/mbret/prose-reader/compare/v41.0.0...v42.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [41.0.0](https://github.com/mbret/prose-reader/compare/v40.0.0...v41.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [40.0.0](https://github.com/mbret/prose-reader/compare/v39.0.0...v40.0.0) (2026-11-05)

### Features

* **metadata-fetcher:** fetch the details of accepted matches ([72b835a](https://github.com/mbret/prose-reader/commit/72b835a3e8fd2055fba8728123146a25b6a7e38b))
* **metadata-fetcher:** give Google Books matches the largest cover ([adbb121](https://github.com/mbret/prose-reader/commit/adbb121c925f4f62cb8c8c98ab742262e567504c))

### Bug Fixes

* **metadata-fetcher:** complete only the best accepted match, and mark its failure ([30894a6](https://github.com/mbret/prose-reader/commit/30894a6c1450c8e123f0845c4e064eab8291ca45))
* **metadata-fetcher:** test the acceptance gate on details, and correct the docs ([9ae6f1f](https://github.com/mbret/prose-reader/commit/9ae6f1fa3d3be44a4b72a4d574273c9b7a19cb99))


## [39.0.0](https://github.com/mbret/prose-reader/compare/v38.0.1...v39.0.0) (2026-11-04)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [38.0.1](https://github.com/mbret/prose-reader/compare/v38.0.0...v38.0.1) (2026-11-03)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [38.0.0](https://github.com/mbret/prose-reader/compare/v37.0.0...v38.0.0) (2026-11-02)

### ⚠ BREAKING CHANGES

* **metadata-fetcher:** `googleBooksLookupFromInput`, `GoogleBooksLookup` and
  `projectGutenbergLookupFromInput` are removed; use
  `identifierValue(input.identifiers, "GoogleBooks")` or
  `identifierValue(input.identifiers, "ProjectGutenberg")` from
  `@prose-reader/archive-reader`. The `matchedIdentifier` option of
  `resolveGoogleBooksVolume` and `resolveProjectGutenbergRecord`, and the
  `matchedProjectGutenbergIdentifier` option of `resolveOpenLibraryDoc`,
  are removed, and candidates no longer carry the input's identifier
  spelling.

### Features

* **metadata-fetcher:** retry rate limits, honouring Retry-After ([bc3cd75](https://github.com/mbret/prose-reader/commit/bc3cd7531de8327e609df2ef1be0fba791f8c32a))

### Bug Fixes

* **metadata-fetcher:** compare identifiers only within a shared namespace ([697b34f](https://github.com/mbret/prose-reader/commit/697b34f202ad12c180b435270570950a4205d2b9))
* **metadata-fetcher:** compare UUIDs and URNs in their own namespace ([5595b91](https://github.com/mbret/prose-reader/commit/5595b9144e70755988b5e4b8a1a1869c191631e6))
* **metadata-fetcher:** leave a blank-scheme URN unscoped, and compare URNs as RFC 8141 does ([dea0dff](https://github.com/mbret/prose-reader/commit/dea0dff6217f2ab943f68606386b9b9aa37f147d)), references [#623](https://github.com/mbret/prose-reader/issues/623)
* **metadata-fetcher:** release the body of a response nobody reads ([2585fcf](https://github.com/mbret/prose-reader/commit/2585fcf88fb93a04836e0f38ef50ef9e5dbf4798))

### Code Refactoring

* **metadata-fetcher:** stop copying the input identifier onto candidates ([4dbc7e2](https://github.com/mbret/prose-reader/commit/4dbc7e2ccfa1186e7956711d7d9d12f7aabc184d))


## [37.0.0](https://github.com/mbret/prose-reader/compare/v36.0.0...v37.0.0) (2026-11-02)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [36.0.0](https://github.com/mbret/prose-reader/compare/v35.0.1...v36.0.0) (2026-10-29)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [35.0.0](https://github.com/mbret/prose-reader/compare/v34.0.0...v35.0.0) (2026-10-28)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [34.0.0](https://github.com/mbret/prose-reader/compare/v33.0.0...v34.0.0) (2026-10-24)

### Features

* **metadata-fetcher:** export the default minScore ([4c8a88c](https://github.com/mbret/prose-reader/commit/4c8a88c62db3c4e4e7e06674fe466b1fcbc1307a))


## [33.0.0](https://github.com/mbret/prose-reader/compare/v32.0.0...v33.0.0) (2026-10-23)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [32.0.0](https://github.com/mbret/prose-reader/compare/v31.0.0...v32.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [31.0.0](https://github.com/mbret/prose-reader/compare/v30.3.0...v31.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [30.3.0](https://github.com/mbret/prose-reader/compare/v30.2.0...v30.3.0) (2026-10-21)

### Features

* **metadata-fetcher:** export FETCHED_METADATA_VERSION ([86e8f72](https://github.com/mbret/prose-reader/commit/86e8f720dc3eabd7021f200ec5ae22b6fc55f575))

### Performance Improvements

* **metadata-fetcher:** let bundlers drop what the imports do not reach ([2bd393c](https://github.com/mbret/prose-reader/commit/2bd393c68d78a9e686165ac666e1c7ff4aea5d89))


## [30.2.0](https://github.com/mbret/prose-reader/compare/v30.1.2...v30.2.0) (2026-10-20)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [30.0.0](https://github.com/mbret/prose-reader/compare/v29.0.0...v30.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [29.0.0](https://github.com/mbret/prose-reader/compare/v28.2.0...v29.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [28.1.0](https://github.com/mbret/prose-reader/compare/v28.0.0...v28.1.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [28.0.0](https://github.com/mbret/prose-reader/compare/v27.0.0...v28.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [27.0.0](https://github.com/mbret/prose-reader/compare/v26.0.0...v27.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [26.0.0](https://github.com/mbret/prose-reader/compare/v25.1.0...v26.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [25.1.0](https://github.com/mbret/prose-reader/compare/v25.0.1...v25.1.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [25.0.0](https://github.com/mbret/prose-reader/compare/v24.0.0...v25.0.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [24.0.0](https://github.com/mbret/prose-reader/compare/v23.0.0...v24.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [23.0.0](https://github.com/mbret/prose-reader/compare/v22.0.2...v23.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [22.0.0](https://github.com/mbret/prose-reader/compare/v21.0.2...v22.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [21.0.0](https://github.com/mbret/prose-reader/compare/v20.0.1...v21.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [20.0.0](https://github.com/mbret/prose-reader/compare/v19.0.0...v20.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [19.0.0](https://github.com/mbret/prose-reader/compare/v18.0.0...v19.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [18.0.0](https://github.com/mbret/prose-reader/compare/v17.0.4...v18.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [17.0.2](https://github.com/mbret/prose-reader/compare/v17.0.1...v17.0.2) (2026-09-26)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [17.0.0](https://github.com/mbret/prose-reader/compare/v16.0.1...v17.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [16.0.0](https://github.com/mbret/prose-reader/compare/v15.0.1...v16.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [15.0.0](https://github.com/mbret/prose-reader/compare/v14.1.0...v15.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [14.0.0](https://github.com/mbret/prose-reader/compare/v13.0.5...v14.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [13.0.0](https://github.com/mbret/prose-reader/compare/v12.0.0...v13.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [12.0.0](https://github.com/mbret/prose-reader/compare/v11.0.0...v12.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [11.0.0](https://github.com/mbret/prose-reader/compare/v10.0.0...v11.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [10.0.0](https://github.com/mbret/prose-reader/compare/v9.0.0...v10.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [9.0.0](https://github.com/mbret/prose-reader/compare/v8.0.1...v9.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [8.0.0](https://github.com/mbret/prose-reader/compare/v7.0.4...v8.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [7.0.0](https://github.com/mbret/prose-reader/compare/v6.0.0...v7.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [6.0.0](https://github.com/mbret/prose-reader/compare/v5.0.0...v6.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [5.0.0](https://github.com/mbret/prose-reader/compare/v4.0.2...v5.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [4.0.1](https://github.com/mbret/prose-reader/compare/v4.0.0...v4.0.1) (2026-09-23)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [4.0.0](https://github.com/mbret/prose-reader/compare/v3.0.0...v4.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [3.0.0](https://github.com/mbret/prose-reader/compare/v2.0.3...v3.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [2.0.3](https://github.com/mbret/prose-reader/compare/v2.0.2...v2.0.3) (2026-09-22)

**Note:** Version bump only for package @prose-reader/metadata-fetcher





## [2.0.0](https://github.com/mbret/prose-reader/compare/v1.374.2...v2.0.0) (2026-09-22)


### ⚠ BREAKING CHANGES

* **deps:** consumers reaching these packages through `require()`
now need Node >=22.12, where `require(esm)` landed unflagged. `import`
is unaffected on any Node that runs them, as is any bundler build.
Documented on the streamer's Node page.

### Features

* **deps:** upgrade xmldoc to 3.x ([#370](https://github.com/mbret/prose-reader/issues/370)) ([1d06cbe](https://github.com/mbret/prose-reader/commit/1d06cbe375e1a16f087e9a00d96a9767adec3e8d))
