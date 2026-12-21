# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

**Note:** Version bump only for package @prose-reader/cfi





## [52.0.0](https://github.com/mbret/prose-reader/compare/v51.0.0...v52.0.0) (2026-12-21)

**Note:** Version bump only for package @prose-reader/cfi





## [51.0.0](https://github.com/mbret/prose-reader/compare/v50.1.0...v51.0.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/cfi





## [50.0.0](https://github.com/mbret/prose-reader/compare/v49.4.0...v50.0.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/cfi





## [49.4.0](https://github.com/mbret/prose-reader/compare/v49.3.0...v49.4.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/cfi





## [49.0.0](https://github.com/mbret/prose-reader/compare/v48.0.0...v49.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/cfi





## [48.0.0](https://github.com/mbret/prose-reader/compare/v47.0.1...v48.0.0) (2026-12-16)

### ⚠ BREAKING CHANGES

* **cfi:** `CfiOffset` is a union, `side` is `CfiSideBias`
  (`"a" | "b"`) and `text` is `[before, after?]`. `parse` throws for a
  side bias other than `a` or `b`.
* **cfi:** `CfiPart` and `CfiSubpath` are removed. A parsed
  point is a `CfiPath`, and the start and the end of a `CfiRange` are
  `CfiPath`s. `CfiOffset.offset` is `CfiOffset.character`, and
  `spatial` is an `[x, y]` pair. `collapse` of a parsed CFI returns a
  `CfiPath`. `parse` throws for a path that does not start with a step,
  for a part after the offset that ends a path, for an indirection
  without a step before it, for two assertions in a row, for a spatial
  offset without two coordinates, for a text assertion with more than
  two values, and for a range whose parent path does not end at a step,
  which `collapse` threw for before. An assertion after a step, such as
  `/2[Hello World]`, is the ID of that step.
* **cfi:** `parse` gives the start and the end of a range relative
  to its parent path, as `CfiPart[][] | CfiOffset`, not with the parent
  path copied in.
* **cfi:** `parse` ignores a parameter with a second `=`, a `,` in
  its name, or a `[`, `(` or `)` that is not escaped. It kept them.
* **cfi:** `parse` keeps the spaces around a text value.
  `collapse`, `compare`, `resolve` and core's `parseCfi` throw for a start
  or end that is only an offset when the parent path ends at no step.
* **cfi:** `parse` returns a CFI without the parameters that do
  not parse, where it threw.
* **cfi:** `parse` throws for an escape outside an assertion, and
  for a parameter outside the brackets of an assertion or without its
  name or its value.
* **cfi:** `resolve` gives a range around the elements a range CFI
  starts and ends at, when they have no offset, in place of a range from
  their first children.
* **cfi:** `resolve` gives the element, without an offset, for a
  character offset on an element step, and `(parent, index)` for the end
  of a chunk that an element ends. `generate` throws for a text offset
  outside its node and for a node outside the root element.
* **cfi:** `serialize` throws for a side bias other than `a` or
  `b`.
* **cfi:** a `resolve` result has no `temporal`, `spatial`,
  `side` or `extensions`. Read them from the parsed CFI.
* **cfi:** the `offset` of a `resolve` result is a `number`.
  `resolveExtensions` is removed.
* **cfi:** write a position between an element's children as its chunk step
* **cfi:** write every CFI with serialize

### Bug Fixes

* **cfi:** collapse a range from its text, and leave compare as it was ([4bebaba](https://github.com/mbret/prose-reader/commit/4bebabafd3a973cfd4056b6255d241363623fb25))
* **cfi:** end a range's parent path at a step, and keep generate's output resolvable ([833b110](https://github.com/mbret/prose-reader/commit/833b110b0e3f097bf861456d9c292db4dbb9ac3b))
* **cfi:** generate one offset per path, and no offset on a range's parent path ([2b802b6](https://github.com/mbret/prose-reader/commit/2b802b6c3daa8b47ffc88ecebb1d5ceafa7ac458))
* **cfi:** generate one offset per path, and no offset on a range's parent path ([da2e735](https://github.com/mbret/prose-reader/commit/da2e735eebbedf86871849162a54fb4b27cc2792))
* **cfi:** ignore a parameter that does not parse, and read the rest of the CFI ([1027db7](https://github.com/mbret/prose-reader/commit/1027db775f3921f5556ea19598346d63016b5df0))
* **cfi:** keep a text assertion as written, and read the spine item once ([6591930](https://github.com/mbret/prose-reader/commit/6591930e52dee26449e64bd71ecb90e869062061))
* **cfi:** keep the parent path of a range below the root element ([58d4762](https://github.com/mbret/prose-reader/commit/58d4762c3da56989ee14fd8c204684f10c5580fd))
* **cfi:** leave out the white space around a cfi in collapse ([05393cd](https://github.com/mbret/prose-reader/commit/05393cdf8aac2b87bf79c3ac57e6db5e6fe8ecc2))
* **cfi:** order a range by the point it starts at, and export collapse ([9e01b89](https://github.com/mbret/prose-reader/commit/9e01b8944b5e11861a7ae1a44da1244fbe1bf087))
* **cfi:** parse a range start or end that is only an offset as that offset ([2eea067](https://github.com/mbret/prose-reader/commit/2eea0679e7a3528590e4575c23d2e8941782fa01)), closes [#904](https://github.com/mbret/prose-reader/issues/904)
* **cfi:** parse only what the grammar allows ([3dee6ef](https://github.com/mbret/prose-reader/commit/3dee6efed375221d1a002576a6c081251c18e09e))
* **cfi:** put a point between two nodes at the start of the later one ([e4b4209](https://github.com/mbret/prose-reader/commit/e4b4209247af4386c983ab33f0a40be8e7ce11a6))
* **cfi:** refuse a comma after a range's end, a `!` with no step before it, and an empty parameter value ([60e0764](https://github.com/mbret/prose-reader/commit/60e076448866dd58efb0824a392aae8ab52e2b9e))
* **cfi:** resolve a range boundary without an offset to before or after its node ([f777124](https://github.com/mbret/prose-reader/commit/f7771240bcb3b730e77b5a0cbeaa126181e5d694))
* **cfi:** throw in serialize for a side bias other than a or b ([b49fd7e](https://github.com/mbret/prose-reader/commit/b49fd7e126de1ff3f671beec7836ce4d212b4227))
* **cfi:** type an offset as one kind of position, and a side bias as a or b ([3fc25a8](https://github.com/mbret/prose-reader/commit/3fc25a88e4d28b29c1e64bcf6b654383cc5656f0))
* **cfi:** write a position between an element's children as its chunk step ([dd34cbf](https://github.com/mbret/prose-reader/commit/dd34cbf275f0287241d6083ae0e0c64057e13eb3))
* **cfi:** write every CFI with serialize ([884ca44](https://github.com/mbret/prose-reader/commit/884ca443edce04e4975801030978ec30d71f1b7e))
* **cfi:** write no empty end of a range, and the text assertions of a range in one node ([ffeb040](https://github.com/mbret/prose-reader/commit/ffeb0405420d47e390c8fc504381398f8b4fcec5))

### Code Refactoring

* **cfi:** give only the DOM position in the resolve result ([690002d](https://github.com/mbret/prose-reader/commit/690002dae65b417324dffb99f96ba84adc5b90e6))
* **cfi:** keep the steps and the offset of a path apart ([55b3b6d](https://github.com/mbret/prose-reader/commit/55b3b6d1c515a4234066146c8ca77729c87500a5))
* **cfi:** read an assertion as one token, and ignore each parameter the grammar does not allow ([6cc3983](https://github.com/mbret/prose-reader/commit/6cc39833bd93aed5ff831edd41030b8b7c2a773c))
* **cfi:** type the resolved offset as a number, and remove resolveExtensions ([1a452f9](https://github.com/mbret/prose-reader/commit/1a452f90ab69ca679e0a88e75375731e3c44055b))


## [47.0.0](https://github.com/mbret/prose-reader/compare/v46.1.0...v47.0.0) (2026-11-22)

**Note:** Version bump only for package @prose-reader/cfi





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

**Note:** Version bump only for package @prose-reader/cfi





## [44.0.0](https://github.com/mbret/prose-reader/compare/v43.0.0...v44.0.0) (2026-11-14)

### ⚠ BREAKING CHANGES

* **deps:** @prose-reader/react-reader needs reactjrx 6: its
  reactjrx peer is `6.x`. @prose-reader/react-native needs Expo SDK 58:
  its expo-file-system peer is `^58.0.0`.

### Build System

* **deps:** upgrade reactjrx to 6, Expo to SDK 58 and the other dependencies ([8b41a66](https://github.com/mbret/prose-reader/commit/8b41a66f69c7d78924eea0ff8bf199a009ad3a47))


## [43.0.0](https://github.com/mbret/prose-reader/compare/v42.0.0...v43.0.0) (2026-11-11)

**Note:** Version bump only for package @prose-reader/cfi





## [42.0.0](https://github.com/mbret/prose-reader/compare/v41.0.0...v42.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/cfi





## [41.0.0](https://github.com/mbret/prose-reader/compare/v40.0.0...v41.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/cfi





## [40.0.0](https://github.com/mbret/prose-reader/compare/v39.0.0...v40.0.0) (2026-11-05)

**Note:** Version bump only for package @prose-reader/cfi





## [39.0.0](https://github.com/mbret/prose-reader/compare/v38.0.1...v39.0.0) (2026-11-04)

**Note:** Version bump only for package @prose-reader/cfi





## [38.0.0](https://github.com/mbret/prose-reader/compare/v37.0.0...v38.0.0) (2026-11-02)

**Note:** Version bump only for package @prose-reader/cfi





## [37.0.0](https://github.com/mbret/prose-reader/compare/v36.0.0...v37.0.0) (2026-11-02)

**Note:** Version bump only for package @prose-reader/cfi





## [36.0.0](https://github.com/mbret/prose-reader/compare/v35.0.1...v36.0.0) (2026-10-29)

**Note:** Version bump only for package @prose-reader/cfi





## [35.0.0](https://github.com/mbret/prose-reader/compare/v34.0.0...v35.0.0) (2026-10-28)

**Note:** Version bump only for package @prose-reader/cfi





## [34.0.0](https://github.com/mbret/prose-reader/compare/v33.0.0...v34.0.0) (2026-10-24)

**Note:** Version bump only for package @prose-reader/cfi





## [33.0.0](https://github.com/mbret/prose-reader/compare/v32.0.0...v33.0.0) (2026-10-23)

**Note:** Version bump only for package @prose-reader/cfi





## [32.0.0](https://github.com/mbret/prose-reader/compare/v31.0.0...v32.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/cfi





## [31.0.0](https://github.com/mbret/prose-reader/compare/v30.3.0...v31.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/cfi





## [30.2.0](https://github.com/mbret/prose-reader/compare/v30.1.2...v30.2.0) (2026-10-20)

**Note:** Version bump only for package @prose-reader/cfi





## [30.0.0](https://github.com/mbret/prose-reader/compare/v29.0.0...v30.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/cfi





## [29.0.0](https://github.com/mbret/prose-reader/compare/v28.2.0...v29.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/cfi





## [28.0.0](https://github.com/mbret/prose-reader/compare/v27.0.0...v28.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/cfi





## [27.0.0](https://github.com/mbret/prose-reader/compare/v26.0.0...v27.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/cfi





## [26.0.0](https://github.com/mbret/prose-reader/compare/v25.1.0...v26.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/cfi





## [25.0.1](https://github.com/mbret/prose-reader/compare/v25.0.0...v25.0.1) (2026-10-10)

### Bug Fixes

* declare the MIT license in every published package ([fefd424](https://github.com/mbret/prose-reader/commit/fefd424c2bf8aba9e925ffb1022fa9ef3a08b15d))


## [25.0.0](https://github.com/mbret/prose-reader/compare/v24.0.0...v25.0.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/cfi





## [24.0.0](https://github.com/mbret/prose-reader/compare/v23.0.0...v24.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/cfi





## [23.0.0](https://github.com/mbret/prose-reader/compare/v22.0.2...v23.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/cfi





## [22.0.0](https://github.com/mbret/prose-reader/compare/v21.0.2...v22.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/cfi





## [21.0.0](https://github.com/mbret/prose-reader/compare/v20.0.1...v21.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/cfi





## [20.0.0](https://github.com/mbret/prose-reader/compare/v19.0.0...v20.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/cfi





## [19.0.0](https://github.com/mbret/prose-reader/compare/v18.0.0...v19.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/cfi





## [18.0.0](https://github.com/mbret/prose-reader/compare/v17.0.4...v18.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/cfi





## [17.0.2](https://github.com/mbret/prose-reader/compare/v17.0.1...v17.0.2) (2026-09-26)

**Note:** Version bump only for package @prose-reader/cfi





## [17.0.1](https://github.com/mbret/prose-reader/compare/v17.0.0...v17.0.1) (2026-09-26)


### Bug Fixes

* **cfi:** read a text assertion spanning lines ([0823177](https://github.com/mbret/prose-reader/commit/08231777bb2db2b36c80895d1b40da86118a87d4))



## [17.0.0](https://github.com/mbret/prose-reader/compare/v16.0.1...v17.0.0) (2026-09-26)


### ⚠ BREAKING CHANGES

* **cfi:** parse throws for strings it used to read in part, such as
a cfi with text after its closing parenthesis or without one, or with a
step or an offset missing its number.

### Bug Fixes

* **cfi:** throw for a string that is only partly a cfi ([a071e27](https://github.com/mbret/prose-reader/commit/a071e27d351cd807139fd9bfa9a0644a95c6dfef))



## [16.0.0](https://github.com/mbret/prose-reader/compare/v15.0.1...v16.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/cfi





## [15.0.0](https://github.com/mbret/prose-reader/compare/v14.1.0...v15.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/cfi





## [14.0.0](https://github.com/mbret/prose-reader/compare/v13.0.5...v14.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/cfi





## [13.0.0](https://github.com/mbret/prose-reader/compare/v12.0.0...v13.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/cfi





## [12.0.0](https://github.com/mbret/prose-reader/compare/v11.0.0...v12.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/cfi





## [11.0.0](https://github.com/mbret/prose-reader/compare/v10.0.0...v11.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/cfi





## [10.0.0](https://github.com/mbret/prose-reader/compare/v9.0.0...v10.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/cfi





## [9.0.0](https://github.com/mbret/prose-reader/compare/v8.0.1...v9.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/cfi





## [8.0.0](https://github.com/mbret/prose-reader/compare/v7.0.4...v8.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/cfi





## [7.0.0](https://github.com/mbret/prose-reader/compare/v6.0.0...v7.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/cfi





## [6.0.0](https://github.com/mbret/prose-reader/compare/v5.0.0...v6.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/cfi





## [5.0.0](https://github.com/mbret/prose-reader/compare/v4.0.2...v5.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/cfi





## [4.0.0](https://github.com/mbret/prose-reader/compare/v3.0.0...v4.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/cfi





## [3.0.0](https://github.com/mbret/prose-reader/compare/v2.0.3...v3.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/cfi





## [2.0.3](https://github.com/mbret/prose-reader/compare/v2.0.2...v2.0.3) (2026-09-22)

**Note:** Version bump only for package @prose-reader/cfi





## [2.0.0](https://github.com/mbret/prose-reader/compare/v1.374.2...v2.0.0) (2026-09-22)

**Note:** Version bump only for package @prose-reader/cfi
