# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

**Note:** Version bump only for package @prose-reader/shared





## [52.0.0](https://github.com/mbret/prose-reader/compare/v51.0.0...v52.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

* **shared:** `@prose-reader/shared` no longer exports `urlJoin` and
  `getParentPath`.

### Code Refactoring

* **shared:** remove urlJoin and getParentPath ([aa046a7](https://github.com/mbret/prose-reader/commit/aa046a725bbcfe7c60af65c7102c87451f865b31))


## [51.0.0](https://github.com/mbret/prose-reader/compare/v50.1.0...v51.0.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/shared





## [50.0.0](https://github.com/mbret/prose-reader/compare/v49.4.0...v50.0.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/shared





## [49.4.0](https://github.com/mbret/prose-reader/compare/v49.3.0...v49.4.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/shared





## [49.2.0](https://github.com/mbret/prose-reader/compare/v49.1.0...v49.2.0) (2026-12-17)

### Features

* **shared:** add isUntypedContentType ([a8d7fb8](https://github.com/mbret/prose-reader/commit/a8d7fb8f8c2c6f8acf238cbe84bd592ab6bdd068)), references [mbret/oboku#1110](https://github.com/mbret/oboku/issues/1110)

### Bug Fixes

* **core:** show the characters of a text file as text, not as markup ([edf44e6](https://github.com/mbret/prose-reader/commit/edf44e63c378959d5c6b2be884c9b9207cd26fbb))


## [49.0.0](https://github.com/mbret/prose-reader/compare/v48.0.0...v49.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/shared





## [48.0.0](https://github.com/mbret/prose-reader/compare/v47.0.1...v48.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/shared





## [47.0.0](https://github.com/mbret/prose-reader/compare/v46.1.0...v47.0.0) (2026-11-22)

**Note:** Version bump only for package @prose-reader/shared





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

**Note:** Version bump only for package @prose-reader/shared





## [43.0.0](https://github.com/mbret/prose-reader/compare/v42.0.0...v43.0.0) (2026-11-11)

**Note:** Version bump only for package @prose-reader/shared





## [42.0.0](https://github.com/mbret/prose-reader/compare/v41.0.0...v42.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/shared





## [41.0.0](https://github.com/mbret/prose-reader/compare/v40.0.0...v41.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/shared





## [40.0.0](https://github.com/mbret/prose-reader/compare/v39.0.0...v40.0.0) (2026-11-05)

**Note:** Version bump only for package @prose-reader/shared





## [39.0.0](https://github.com/mbret/prose-reader/compare/v38.0.1...v39.0.0) (2026-11-04)

**Note:** Version bump only for package @prose-reader/shared





## [38.0.0](https://github.com/mbret/prose-reader/compare/v37.0.0...v38.0.0) (2026-11-02)

**Note:** Version bump only for package @prose-reader/shared





## [37.0.0](https://github.com/mbret/prose-reader/compare/v36.0.0...v37.0.0) (2026-11-02)

**Note:** Version bump only for package @prose-reader/shared





## [36.0.0](https://github.com/mbret/prose-reader/compare/v35.0.1...v36.0.0) (2026-10-29)

### ⚠ BREAKING CHANGES

* **core:** SettingsInterface loses _inputSettings and
  _outputSettings, and SettingsManager loses _settings$. A SettingsManager
  subclass implements getComputedSettings in place of getOutputSettings,
  returning only the computed settings, and its second type parameter is
  those computed settings. @prose-reader/shared no longer exports
  shallowMergeIfDefined.

### Code Refactoring

* **core:** type extend from its receiver and merge the computed settings in the base ([72a65d1](https://github.com/mbret/prose-reader/commit/72a65d1e7fdb73f94c465d50ae4149e86a0cf577))


## [35.0.0](https://github.com/mbret/prose-reader/compare/v34.0.0...v35.0.0) (2026-10-28)

**Note:** Version bump only for package @prose-reader/shared





## [34.0.0](https://github.com/mbret/prose-reader/compare/v33.0.0...v34.0.0) (2026-10-24)

**Note:** Version bump only for package @prose-reader/shared





## [33.0.0](https://github.com/mbret/prose-reader/compare/v32.0.0...v33.0.0) (2026-10-23)

**Note:** Version bump only for package @prose-reader/shared





## [32.0.0](https://github.com/mbret/prose-reader/compare/v31.0.0...v32.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/shared





## [31.0.0](https://github.com/mbret/prose-reader/compare/v30.3.0...v31.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/shared





## [30.2.0](https://github.com/mbret/prose-reader/compare/v30.1.2...v30.2.0) (2026-10-20)

**Note:** Version bump only for package @prose-reader/shared





## [30.0.0](https://github.com/mbret/prose-reader/compare/v29.0.0...v30.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/shared





## [29.0.0](https://github.com/mbret/prose-reader/compare/v28.2.0...v29.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/shared





## [28.0.0](https://github.com/mbret/prose-reader/compare/v27.0.0...v28.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/shared





## [27.0.0](https://github.com/mbret/prose-reader/compare/v26.0.0...v27.0.0) (2026-10-19)

### ⚠ BREAKING CHANGES

* **streamer:** `Manifest.spineItems[].containerUri` is required. A
  manifest built by hand states the uri of the archive record each spine
  item shows. Manifests generated by the streamer carry it. A manifest
  saved before this release lacks it: generate it again.

### Features

* **streamer:** carry each spine item's archive record in the manifest ([269ad72](https://github.com/mbret/prose-reader/commit/269ad72fc36650f0a76b9d6e794536438411da38)), references [#413](https://github.com/mbret/prose-reader/issues/413)


## [26.0.0](https://github.com/mbret/prose-reader/compare/v25.1.0...v26.0.0) (2026-10-19)

### ⚠ BREAKING CHANGES

* **streamer:** `Manifest.mediaType` is required. A manifest built by
  hand states the media type of the book it stands for,
  `application/octet-stream` when it is none. Manifests generated by the
  streamer carry it. A manifest saved before this release lacks it:
  generate it again.

### Features

* **streamer:** carry the book's media type in the manifest ([a3aa009](https://github.com/mbret/prose-reader/commit/a3aa0091c0444ded166ed7e3b1a86b0bfacae650))


## [25.1.0](https://github.com/mbret/prose-reader/compare/v25.0.1...v25.1.0) (2026-10-10)

### Features

* **shared:** move the md5 out of @prose-reader/koreader ([a7f37ee](https://github.com/mbret/prose-reader/commit/a7f37ee864f33d9232f8eb05cae4bcf5b2d1cab5))


## [25.0.0](https://github.com/mbret/prose-reader/compare/v24.0.0...v25.0.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/shared





## [24.0.0](https://github.com/mbret/prose-reader/compare/v23.0.0...v24.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/shared





## [23.0.0](https://github.com/mbret/prose-reader/compare/v22.0.2...v23.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/shared





## [22.0.0](https://github.com/mbret/prose-reader/compare/v21.0.2...v22.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/shared





## [21.0.0](https://github.com/mbret/prose-reader/compare/v20.0.1...v21.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/shared





## [20.0.0](https://github.com/mbret/prose-reader/compare/v19.0.0...v20.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/shared





## [19.0.0](https://github.com/mbret/prose-reader/compare/v18.0.0...v19.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/shared





## [18.0.0](https://github.com/mbret/prose-reader/compare/v17.0.4...v18.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/shared





## [17.0.0](https://github.com/mbret/prose-reader/compare/v16.0.1...v17.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/shared





## [16.0.0](https://github.com/mbret/prose-reader/compare/v15.0.1...v16.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/shared





## [15.0.0](https://github.com/mbret/prose-reader/compare/v14.1.0...v15.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/shared





## [14.0.0](https://github.com/mbret/prose-reader/compare/v13.0.5...v14.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/shared





## [13.0.0](https://github.com/mbret/prose-reader/compare/v12.0.0...v13.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/shared





## [12.0.0](https://github.com/mbret/prose-reader/compare/v11.0.0...v12.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/shared





## [11.0.0](https://github.com/mbret/prose-reader/compare/v10.0.0...v11.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/shared





## [10.0.0](https://github.com/mbret/prose-reader/compare/v9.0.0...v10.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/shared





## [9.0.0](https://github.com/mbret/prose-reader/compare/v8.0.1...v9.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/shared





## [8.0.0](https://github.com/mbret/prose-reader/compare/v7.0.4...v8.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/shared





## [7.0.0](https://github.com/mbret/prose-reader/compare/v6.0.0...v7.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/shared





## [6.0.0](https://github.com/mbret/prose-reader/compare/v5.0.0...v6.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/shared





## [5.0.0](https://github.com/mbret/prose-reader/compare/v4.0.2...v5.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/shared





## [4.0.0](https://github.com/mbret/prose-reader/compare/v3.0.0...v4.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/shared





## [3.0.0](https://github.com/mbret/prose-reader/compare/v2.0.3...v3.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/shared





## [2.0.3](https://github.com/mbret/prose-reader/compare/v2.0.2...v2.0.3) (2026-09-22)

**Note:** Version bump only for package @prose-reader/shared





## [2.0.0](https://github.com/mbret/prose-reader/compare/v1.374.2...v2.0.0) (2026-09-22)

**Note:** Version bump only for package @prose-reader/shared
