# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

* **core:** mount() throws on a reader that an enhancer built
  with a spread. An enhancer outside the repository must return
  extendReader(reader, extension).
* **core:** on a screen that reports safe area insets, the text of
  reflowable pages moves away from the edges. A browser reports them only
  to a page with `viewport-fit=cover`. Set `safeAreaInsets: false` to keep
  the old margins.

### Features

* **core:** build each enhancer's reader with extendReader() ([c95fb21](https://github.com/mbret/prose-reader/commit/c95fb21dfe9dd498ac1323749488d7eaeae58d27))
* **core:** follow the notch when the screen turns from one landscape to the other ([63b90b3](https://github.com/mbret/prose-reader/commit/63b90b38eb01916132208edabc3819fed2237d3f))
* **core:** grow the page margins by the safe area insets the app gives ([c2f53dc](https://github.com/mbret/prose-reader/commit/c2f53dcff40c18031cc303825d32a9ca02bbbd38))
* **core:** read the safe area insets of the screen by default ([185ee9c](https://github.com/mbret/prose-reader/commit/185ee9cc5e96a68a7ef8585752c5094908b30312))


## [52.0.0](https://github.com/mbret/prose-reader/compare/v51.0.0...v52.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

* **core:** core no longer reads a `file://` manifest href as a bare
  path. A manifest that names its items with `file://` hrefs names them with
  urls that resolve relative references, such as `https://book.invalid/`.
* **core:** the `pageVerticalMargin` and `pageHorizontalMargin`
  settings give way to `pageMarginTop`, `pageMarginRight`,
  `pageMarginBottom` and `pageMarginLeft`, each `24` by default. Replace
  `pageVerticalMargin: n` with `pageMarginTop: n, pageMarginBottom: n`,
  and `pageHorizontalMargin: n` with `pageMarginLeft: n, pageMarginRight: n`.
  `reader.getPageMargins()` returns `{ top, right, bottom, left }` in place
  of `{ vertical, horizontal }`: read `top` or `bottom` in place of
  `vertical`, and `left` or `right` in place of `horizontal`.

### Features

* **core:** give each side of a page its own margin ([32092b3](https://github.com/mbret/prose-reader/commit/32092b38bfbada643a8e1ba8804b336157a26c3c))

### Bug Fixes

* **core:** resolve the href of a manifest item as a url, with no file:// strip ([fe64219](https://github.com/mbret/prose-reader/commit/fe6421945a015e08f9b34938ae06464bcbf30093)), references [#1021](https://github.com/mbret/prose-reader/issues/1021)


## [51.0.0](https://github.com/mbret/prose-reader/compare/v50.1.0...v51.0.0) (2026-12-18)

### Features

* **core:** accept a Promise from getResource ([db1efe2](https://github.com/mbret/prose-reader/commit/db1efe2b590e7a0056388fc3a14d1bc0b72144e4))

### Bug Fixes

* **core:** keep a chapter off the blank page of an odd-width spread ([e4b4418](https://github.com/mbret/prose-reader/commit/e4b441808bd987ff7b3b935438301f1307e5d705))


## [50.0.0](https://github.com/mbret/prose-reader/compare/v49.4.0...v50.0.0) (2026-12-18)

### Performance Improvements

* **core:** look up toc candidates by href on demand, like the fallback ([05444d0](https://github.com/mbret/prose-reader/commit/05444d08ea29c1e61da561a7973c86545cf0d36b))
* **core:** resolve offscreen chapter fallbacks on demand ([c79b44c](https://github.com/mbret/prose-reader/commit/c79b44ca18a9b0f5f7eaf8e70d85a559e6d67014))


## [49.4.0](https://github.com/mbret/prose-reader/compare/v49.3.0...v49.4.0) (2026-12-18)

### Features

* **core:** give the pages that a range starts and ends on ([fc9e7c9](https://github.com/mbret/prose-reader/commit/fc9e7c9a6cccf463d58a1ffc77b6693b4af80324))

### Bug Fixes

* **core:** leave the links of an image map in the tab order ([15fcfa4](https://github.com/mbret/prose-reader/commit/15fcfa4fc5455af40bc9d1d6d76e90eec8ea6506))
* **core:** take what is off screen out of the keyboard tab order ([7bbd30f](https://github.com/mbret/prose-reader/commit/7bbd30f1a7295086fbf95082d8203f9fa536ed83))


## [49.3.0](https://github.com/mbret/prose-reader/compare/v49.2.0...v49.3.0) (2026-12-17)

### Features

* **react-reader:** show the chapter title above the page and the progress below it ([ae6fad1](https://github.com/mbret/prose-reader/commit/ae6fad115bb548afdf94e8d6afad77a6a6de9e8a))


## [49.2.0](https://github.com/mbret/prose-reader/compare/v49.1.0...v49.2.0) (2026-12-17)

### Features

* **core:** let a renderer say that its item has no text ([3581071](https://github.com/mbret/prose-reader/commit/3581071cd7fadbc903f7242373d540928336da69))

### Bug Fixes

* **core:** do not fetch an image for a headless render ([74241c5](https://github.com/mbret/prose-reader/commit/74241c58b8058dcfd3ad39bef0e55df4b0cfb2fb))
* **core:** parse the headless document from the page the frame loads ([94d42b4](https://github.com/mbret/prose-reader/commit/94d42b466bb150f2b7c621d80fcbd7de20dad425))
* **core:** render headless the page a text file is shown as ([98049cd](https://github.com/mbret/prose-reader/commit/98049cdf64563a1a75cbc527bbf3d47de7871af7))
* **core:** show the characters of a text file as text, not as markup ([edf44e6](https://github.com/mbret/prose-reader/commit/edf44e63c378959d5c6b2be884c9b9207cd26fbb))


## [49.0.0](https://github.com/mbret/prose-reader/compare/v48.0.0...v49.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/core





## [48.0.0](https://github.com/mbret/prose-reader/compare/v47.0.1...v48.0.0) (2026-12-16)

### ⚠ BREAKING CHANGES

* **core:** `@prose-reader/core` no longer exports
  `CfiResolveHookParams`, `CfiTransformHook` or `CfiGenerateHookParams`.
* **core:** `@prose-reader/core` no longer exports `parseCfi`,
  `resolveCfi`, `generateRootCfi`, `generateCfiForSpineItemPage`,
  `generateCfiFromRange` or `getItemAnchor`. Use the methods of
  `reader.cfi`. The `ProseParsedCfi` type is still exported.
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
* **core:** `ConsolidatedResource` is a union, without `offset` and
  `spineItem`. `reader.cfi.parseCfi` returns `ProseParsedCfi | undefined`,
  without `offset`.
* **core:** `PageEntry.firstVisibleNode` is a `NodePosition`: its
  `offset` is optional.
* **cfi:** `parse` gives the start and the end of a range relative
  to its parent path, as `CfiPart[][] | CfiOffset`, not with the parent
  path copied in.
* **cfi:** `parse` keeps the spaces around a text value.
  `collapse`, `compare`, `resolve` and core's `parseCfi` throw for a start
  or end that is only an offset when the parent path ends at no step.
* **core:** `reader.cfi.getSpineItemFromCfi` is removed. Use
  `reader.spineItemsManager.get(reader.cfi.parseCfi(cfi)?.itemIndex)`.
* **core:** `reader.cfi.parseCfi` can return `undefined`.
  `reader.cfi.resolveCfi` no longer returns `itemIndex` and `isCfiRange`.
  `ConsolidatedResource.itemIndex` and `isCfiRange` are optional.
* **core:** `reader.cfi.resolveCfi(parsedCfi)` takes the read
  itself, not `{ cfi }`.
* **core:** InternalNavigationAnchor.isPageElement is now
  anchor.place.isPageElement, and InternalNavigationAnchor is a union by
  state.
* **core:** ProseParsedCfi has parsed and isRootCfi. The resolveCfi
  export takes a ProseParsedCfi, and the isRootCfi export is removed: use
  reader.cfi.
* **core:** read a cfi only through parseCfi
* **cfi:** the `offset` of a `resolve` result is a `number`.
  `resolveExtensions` is removed.

### Bug Fixes

* **cfi:** end a range's parent path at a step, and keep generate's output resolvable ([833b110](https://github.com/mbret/prose-reader/commit/833b110b0e3f097bf861456d9c292db4dbb9ac3b))
* **cfi:** keep a text assertion as written, and read the spine item once ([6591930](https://github.com/mbret/prose-reader/commit/6591930e52dee26449e64bd71ecb90e869062061))
* **cfi:** parse a range start or end that is only an offset as that offset ([2eea067](https://github.com/mbret/prose-reader/commit/2eea0679e7a3528590e4575c23d2e8941782fa01)), closes [#904](https://github.com/mbret/prose-reader/issues/904)
* **core:** a position where no page counts is on the page that holds it ([6e3a27d](https://github.com/mbret/prose-reader/commit/6e3a27dab019839fe6b8f77a8da1b7a2d9c5e676))
* **core:** an edge where no page counts follows the reading order ([e782093](https://github.com/mbret/prose-reader/commit/e782093b250441e8a17e234e9e676edc9f612a43))
* **core:** anchor a page that starts at an element at the element itself ([9e208e3](https://github.com/mbret/prose-reader/commit/9e208e3ed050cd5cdf8bd9c8239c5fdda874f29d))
* **core:** keep the exact CFI of a range around the body element ([3fe3021](https://github.com/mbret/prose-reader/commit/3fe3021cb3f9a911d7531ab58155f3191f13cc9c))
* **core:** measure the text of an element with no box only when it has display contents ([8e01895](https://github.com/mbret/prose-reader/commit/8e01895b522a0ab318425b658a7fd29f17df8f2b))
* **core:** read a cfi once on each path, through the cfi.beforeResolve hooks ([64e3802](https://github.com/mbret/prose-reader/commit/64e3802774d5cb7547fe2a9126a477078d5adea0))
* **core:** read a cfi that cannot be read as nothing ([05a6acd](https://github.com/mbret/prose-reader/commit/05a6acd11c26303153b90fffecb738c2e8c1cc42))
* **core:** read a headless document in the charset its content type declares ([4f4a458](https://github.com/mbret/prose-reader/commit/4f4a45813b9bde6709c4e5e746d99a33ab864f93))
* **core:** read a whole code point to find the start of a character ([77c2963](https://github.com/mbret/prose-reader/commit/77c296341a93e13d472de775e20176f33e7fbd95))
* **core:** render headless a document whose content type has parameters ([1d752de](https://github.com/mbret/prose-reader/commit/1d752de38bfe2ac2640af0deb3aff6ed7032b499))
* **core:** start a page at its first character in the order of its text ([8576d53](https://github.com/mbret/prose-reader/commit/8576d530743dead1104ce6a3fde836e2ab8b80e4))
* **core:** start a page in its first text, before the inline elements that follow ([91af491](https://github.com/mbret/prose-reader/commit/91af491c0b058dae8de650af68b1deff5df0a4e6))
* **core:** start a page of blank preformatted lines in those lines ([088d705](https://github.com/mbret/prose-reader/commit/088d705c6358a92349d2f497908f48014b4f2f82))
* **core:** take a selector place that no cfi names as finding nothing ([fd938f4](https://github.com/mbret/prose-reader/commit/fd938f401f2359fe95710c28fb87a2c38e1f11f4))
* **core:** the last page of a spine item ends with the item ([d79426e](https://github.com/mbret/prose-reader/commit/d79426eedf0038f58fca8ba16dd821e433683d17))
* **core:** the pages of a vertical page turn go down the item ([1b4c9a6](https://github.com/mbret/prose-reader/commit/1b4c9a6dc525ee45cd81987489a86c6fd3deeee6)), references [#788](https://github.com/mbret/prose-reader/issues/788)
* **enhancer-annotations:** read each cfi once while the lists hold it ([0c67647](https://github.com/mbret/prose-reader/commit/0c67647e10f51a83d321f67195482e9ba0cd0dc4))

### Code Refactoring

* **cfi:** keep the steps and the offset of a path apart ([55b3b6d](https://github.com/mbret/prose-reader/commit/55b3b6d1c515a4234066146c8ca77729c87500a5))
* **cfi:** type the resolved offset as a number, and remove resolveExtensions ([1a452f9](https://github.com/mbret/prose-reader/commit/1a452f90ab69ca679e0a88e75375731e3c44055b))
* **core:** an anchor's place holds whether it is an element of the page ([e2addcf](https://github.com/mbret/prose-reader/commit/e2addcf7feb694dbae145bc2249dcc60d575e9ec))
* **core:** drop the cfi hook types that nothing uses ([b0da539](https://github.com/mbret/prose-reader/commit/b0da539d05e2f7f5022df2068918a9b4ccd48ced))
* **core:** export no cfi function that skips the cfi hooks ([1a4bb0e](https://github.com/mbret/prose-reader/commit/1a4bb0e7e77677e1c5860be460398ddbcd1e1cac))
* **core:** pass the read of a cfi as the argument of resolveCfi ([7b13d4a](https://github.com/mbret/prose-reader/commit/7b13d4a4e79270a5001905ba8056e94f4e93bf28))
* **core:** read a cfi only through parseCfi ([8aa3af6](https://github.com/mbret/prose-reader/commit/8aa3af67b69687af9e024568f40325178f4a302f))
* **core:** remove reader.cfi.getSpineItemFromCfi ([b39dc7c](https://github.com/mbret/prose-reader/commit/b39dc7c2658f22d68f35eb9f8142201b943834ec))
* **core:** type a located resource as a cfi that can be read or one that cannot ([1a34d46](https://github.com/mbret/prose-reader/commit/1a34d467e253043355ad484c08a4a6986df9083c))


## [47.0.0](https://github.com/mbret/prose-reader/compare/v46.1.0...v47.0.0) (2026-11-22)

**Note:** Version bump only for package @prose-reader/core





## [46.1.0](https://github.com/mbret/prose-reader/compare/v46.0.0...v46.1.0) (2026-11-21)

### Features

* **core:** export getNextNodeInDocumentOrder ([42ff512](https://github.com/mbret/prose-reader/commit/42ff5124cff93760b88106534c70c9ddd67c303e))


## [46.0.0](https://github.com/mbret/prose-reader/compare/v45.0.0...v46.0.0) (2026-11-21)

### ⚠ BREAKING CHANGES

* **core:** `locateResource()` gives no page to a cfi of a reflowable
  item, other than one that names only its item, while a layout that can
  change its item is pending, unless the cfi was located on the published
  pages. `absolutePageIndex` is the page the published pages give, and is
  `undefined` until the first pages are published.
  `spine.locator._getAbsolutePageIndexFromPageIndex` is removed, and
  `ResourcesLocator.locate` is private.

  Part of [#718](https://github.com/mbret/prose-reader/issues/718), 5.2. Part of [#835](https://github.com/mbret/prose-reader/issues/835), defect 4.
* **core:** `reader.navigation.scrollNavigationController.scrollPositionKnownToReader$` is removed. The end of a scroll of the user's was its one reader and no longer needs it. Commit d8afac2 removed it without this note.
* **core:** a located cfi of a reflowable item that is not loaded has
  no `itemPageIndex` and no `absolutePageIndex`, where it had the first page
  of its item. `meta` no longer holds the fields of the located resource.
  `consolidate` is no longer exported.

  Part of [#718](https://github.com/mbret/prose-reader/issues/718), 5.2. Part of [#835](https://github.com/mbret/prose-reader/issues/835), defect 4.
* every `@prose-reader/*` package is published as an ES module only. The CommonJS builds (`dist/**/*.cjs`) are removed, and every package declares `engines.node >=22.12`.

  - With `import` or a bundler, Metro included, no change is necessary.
  - On Node.js 22.12 or later, `require()` loads the ES module build.
  - On an older Node.js, use `await import()`, or convert the file to an ES module.
  - In TypeScript, an ES module file resolves the types from TypeScript 5.0, with `bundler`, `node16` or `nodenext` resolution. A CommonJS file needs `"module": "nodenext"` and TypeScript 5.8 or later. Under `node16`, use `await import()`, or convert the file to an ES module.
  - If a test runner loads modules with its own CommonJS loader, for example Jest without ES module support, transform `@prose-reader/*` or enable ES module support in the runner.
  - The `module` field, and the `react-native` field of `@prose-reader/react-native`, are removed. Both named the same file as `main`, which tools read instead.

### Bug Fixes

* **core:** begin no user scroll before the spine items are first laid out ([803d7b8](https://github.com/mbret/prose-reader/commit/803d7b8bdce5aea7e2b4db28c21a42254bb363bb))
* **core:** give a located resource a page only when the reader knows it ([cfded12](https://github.com/mbret/prose-reader/commit/cfded123853c3613416aa299ba3d0266f8da2b0a)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **core:** keep the page of a scroll when the page turn mode changes ([d8afac2](https://github.com/mbret/prose-reader/commit/d8afac2d5996f4155f6c5ce7a61ff56204852010))
* **core:** locate resources on the published pages ([407d965](https://github.com/mbret/prose-reader/commit/407d96556735419f7d70db61987b7a1542f1f6a4)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **core:** navigate at each move of a user scroll ([fafaaf3](https://github.com/mbret/prose-reader/commit/fafaaf3d0b0a9825b32539d0c325c95c854f1b45)), closes [#779](https://github.com/mbret/prose-reader/issues/779)
* **core:** open at the target when the user scrolls before the first layout ([cb3c6c7](https://github.com/mbret/prose-reader/commit/cb3c6c7ed1114b9aa3290b9eca827a14e0e5cc35))
* **core:** tell by which end a scroll came into its spine item ([0ea5eb5](https://github.com/mbret/prose-reader/commit/0ea5eb552df302798cd636de0f62696dbd30cda2))
* **core:** withdraw a located page as soon as its item unloads ([8a73d0b](https://github.com/mbret/prose-reader/commit/8a73d0b99edf5275c997fc776253165d5d7aef0f)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* ship ES modules only, and check every published package's types ([88122a6](https://github.com/mbret/prose-reader/commit/88122a6393a41e8b55b775c5507443a0c0ca72e7))
* ship the doc comments in the published declarations ([a25eefe](https://github.com/mbret/prose-reader/commit/a25eefe318ecc277931fc6c2e23fd4b933d7b6a3))

### Tests

* **core:** hold the direction of a position in a table ([50513bd](https://github.com/mbret/prose-reader/commit/50513bdfe7b322ea738199fbe2e39ad0e2bf9953))


## [45.0.0](https://github.com/mbret/prose-reader/compare/v44.0.0...v45.0.0) (2026-11-16)

### ⚠ BREAKING CHANGES

* **shared:** `getUrlExtension` is no longer exported from
  @prose-reader/shared: use `getUriExtension` for a file name or an
  archive path. `detectMimeTypeFromName` keeps a `#` or a `?` in the name:
  use `detectMimeTypeFromUrl` for a url.
* **core:** `SpineItem.numberOfPages` is removed. Read
  `spineItem.pageGeometry.numberOfPages`. `reader.spine.locator` no
  longer has `spineItemLocator` or
  `getSafeSpineItemPositionFromUnsafeSpineItemPosition`.
  `reader.navigation.navigationResolver` no longer has
  `spineItemNavigator`. The `Spine` and `Pages` constructors no longer
  take the item locator.
* **core:** `watch(key)` compares a field by identity: a field that
  gets a new object with equal contents is now reported. The viewport's
  `pageSize` keeps its object while the size is unchanged.

### Features

* **core:** give the box of every spine item as `reader.spine.layoutInfo` ([5be4eaa](https://github.com/mbret/prose-reader/commit/5be4eaac0baa1f2974b8ae50fd282f8d55cf6545))

### Bug Fixes

* **core:** clamp a navigation within the box of every spine item ([d2053aa](https://github.com/mbret/prose-reader/commit/d2053aa6a979aa77cf9c20363e412dd2b7e93512)), closes [#793](https://github.com/mbret/prose-reader/issues/793)
* **core:** compare a watched field by identity ([7b881e3](https://github.com/mbret/prose-reader/commit/7b881e380789c5645e05e5ec06e3d80bcf2df52b)), closes [#693](https://github.com/mbret/prose-reader/issues/693)
* **core:** end a user scroll on the request, not on the navigation ([0e1c0fc](https://github.com/mbret/prose-reader/commit/0e1c0fc374fe7131c18a4e72e75e4ea85e0f8c65))
* **core:** end a user scroll when another navigation is made ([4aa2f93](https://github.com/mbret/prose-reader/commit/4aa2f936b127623396323819f417ce3b7b322156))
* **core:** find a node's page and a page's anchor where the frame sits ([d62d3c2](https://github.com/mbret/prose-reader/commit/d62d3c24dc4b186f39b1ca6a0b5fdc1ce78dd0d7)), closes [#795](https://github.com/mbret/prose-reader/issues/795), references [#713](https://github.com/mbret/prose-reader/issues/713)
* **core:** give a page one size, and measure the frame's layout size unrounded ([577d54e](https://github.com/mbret/prose-reader/commit/577d54ee5b078c2d30359901d12e55777cf4fd78))
* **core:** name the stream for what it tells, and end it with the reader ([d55ca9e](https://github.com/mbret/prose-reader/commit/d55ca9edfcd53bd4dae2f09ed38e7d3e145d594d))
* **core:** read a page anchor's caret inside its line box ([feeb8d5](https://github.com/mbret/prose-reader/commit/feeb8d5f4c3c734f43bc3a69228fdb02ed029358))
* **core:** report a watched DOM element replaced by another ([cedb0c4](https://github.com/mbret/prose-reader/commit/cedb0c476f323d58b9bdb779cb091ed278f59cc9)), closes [#693](https://github.com/mbret/prose-reader/issues/693)
* **core:** restore from the anchor in right-to-left and vertical items ([8ed84c8](https://github.com/mbret/prose-reader/commit/8ed84c823c5b1b3eba1b61f021d2fe901237910f))
* **shared:** an object isShallowEqual cannot read equals only itself ([8da6050](https://github.com/mbret/prose-reader/commit/8da605097a6a6124761e2d105c1a90573f10bb8a)), closes [#693](https://github.com/mbret/prose-reader/issues/693), references [#693](https://github.com/mbret/prose-reader/issues/693)
* **shared:** read the extension of a file name after its last dot ([7752912](https://github.com/mbret/prose-reader/commit/7752912da29e474f9367b9f799087cdb4a58e6a6)), closes [#665](https://github.com/mbret/prose-reader/issues/665), references [#12](https://github.com/mbret/prose-reader/issues/12) [#12](https://github.com/mbret/prose-reader/issues/12)

### Code Refactoring

* **core:** give each spine item one model of its pages ([b453353](https://github.com/mbret/prose-reader/commit/b453353d3497fec1484e982eba70703080c378cb))


## [44.0.0](https://github.com/mbret/prose-reader/compare/v43.0.0...v44.0.0) (2026-11-14)

### ⚠ BREAKING CHANGES

* **deps:** @prose-reader/react-reader needs reactjrx 6: its
  reactjrx peer is `6.x`. @prose-reader/react-native needs Expo SDK 58:
  its expo-file-system peer is `^58.0.0`.
* **core:** `deferNextResult` is no longer exported from `@prose-reader/core`. `SpineItem.layout()` lays the item out only while something subscribes to the Observable it returns.

### Features

* **core:** export reportRecoveredError for enhancers ([9cb57f8](https://github.com/mbret/prose-reader/commit/9cb57f89c1e6fb6997fbbb4c89e0b475d009461a))
* **core:** make HookManager.getHooks public ([762489d](https://github.com/mbret/prose-reader/commit/762489d2e49b6023bb6c6a9286dd1875b74e25e6))

### Bug Fixes

* **core:** do not hold a layout that follows a pass that started ([926e44b](https://github.com/mbret/prose-reader/commit/926e44b6ccc6e6b9382485681901e31db2e310a4))
* **core:** give a spine item no size from a frame whose document has not loaded ([efc1767](https://github.com/mbret/prose-reader/commit/efc176766f6365ad999d7602e8ef981597b37912)), references [mbret/prose-reader#763](https://github.com/mbret/prose-reader/issues/763) [mbret/prose-reader#763](https://github.com/mbret/prose-reader/issues/763)
* **core:** give an HTML spine item a size from its frame only while its document is loaded ([ad8670e](https://github.com/mbret/prose-reader/commit/ad8670eb499d038b7459586495685a5aa2524fdc)), references [mbret/prose-reader#763](https://github.com/mbret/prose-reader/issues/763)
* **core:** give the same isReady$ stream on every read ([2c91d92](https://github.com/mbret/prose-reader/commit/2c91d922333b7b58dd217aab851f60a1b96e5df4))
* **core:** give the same pagination stream on every read ([3070d9d](https://github.com/mbret/prose-reader/commit/3070d9db6c4989d35ddc7361129539276e4019da))
* **core:** keep a scrolling book on its place when a layout comes while the user scrolls ([3718d6e](https://github.com/mbret/prose-reader/commit/3718d6e1716ea8c8a19f666b751f152a9c1d63fd)), references [#508](https://github.com/mbret/prose-reader/issues/508)
* **core:** keep laying out the spine when the layout of an item fails ([b5e6d76](https://github.com/mbret/prose-reader/commit/b5e6d76546f1651e166bddeb4b7f2cd3803751c7)), references [#719](https://github.com/mbret/prose-reader/issues/719)
* **core:** lay out again an item laid out at another page size ([44a5f8c](https://github.com/mbret/prose-reader/commit/44a5f8cf01e102e05747d9a858e0d0ab7585e638))
* **core:** lay out for a loaded item once the viewport is free ([dd1d2e3](https://github.com/mbret/prose-reader/commit/dd1d2e3b60a96401a2aba74ee262d090329415bf))
* **core:** observe the size of the viewport with one observer ([37eed74](https://github.com/mbret/prose-reader/commit/37eed74a9ef0f13029ace6b370cd746c2d6bf90a))
* **core:** restore the navigation as soon as a layout has moved what it shows ([c9070fb](https://github.com/mbret/prose-reader/commit/c9070fba51513b39e931c2acbb9a00bd1eb58221))
* **core:** return a failed layout pass to the requested state ([a7364c4](https://github.com/mbret/prose-reader/commit/a7364c4ef6bf4feb7961726f1a678fd40076e21b))
* **core:** run each layout hook on its own, so one that throws skips no other ([0dcc6fe](https://github.com/mbret/prose-reader/commit/0dcc6feb2b1e7dae9463b9417baa5a257c86d178)), closes [#719](https://github.com/mbret/prose-reader/issues/719)
* **core:** start a resize observer in an animation frame, not during a report ([5979228](https://github.com/mbret/prose-reader/commit/597922847327d3934bfbc243c0e7a377443f0416)), references [mbret/prose-reader#763](https://github.com/mbret/prose-reader/issues/763)
* **core:** stop the layout of an item when its pass is cancelled ([20646b1](https://github.com/mbret/prose-reader/commit/20646b1d84a0c6e75f1297045b2918c2c2e2a9e4))
* **core:** take one size from a renderer for each layout of its item ([d7450d1](https://github.com/mbret/prose-reader/commit/d7450d1be71c0b487b2dde30415ed644a5d3e1f2))

### Performance Improvements

* **core:** lay out again only the items a request changes or moves ([5593875](https://github.com/mbret/prose-reader/commit/5593875484d1339722134f7cd80d75962878478a))
* **core:** read whether the book is fully pre-paginated from the context, not from every spine item ([033dcc0](https://github.com/mbret/prose-reader/commit/033dcc061942d18b92518f98d818d96bd0364cd1))
* **core:** spend the frames of page resolution on pages with a document only ([78d3632](https://github.com/mbret/prose-reader/commit/78d3632a37919086648d6a745ee39768a3866512))

### Build System

* **deps:** upgrade reactjrx to 6, Expo to SDK 58 and the other dependencies ([8b41a66](https://github.com/mbret/prose-reader/commit/8b41a66f69c7d78924eea0ff8bf199a009ad3a47))


## [43.0.0](https://github.com/mbret/prose-reader/compare/v42.0.0...v43.0.0) (2026-11-11)

### ⚠ BREAKING CHANGES

* **core:** `reader.utils.injectScopedCSS` no longer takes a
  document. It injects into the reader's document: replace
  `injectScopedCSS(document, scope, style)` with
  `injectScopedCSS(scope, style)`. It also replaces every `${id}` in the
  style, not only the first one.
* **core:** reader.$.destroy$ is an Observable, not a Subject: only
  the reader emits it.
* **core:** the spine layout lifecycle,
  reader.spine.pages.spineLayout.lifecycle$, emits a third stage,
  { stage: "layingOut" }, between "requested" and "laidOut", as a pass starts
  to lay the spine items out. Code that takes every stage other than
  "requested" for a completed pass must check for "laidOut".

### Features

* **core:** announce when a layout pass starts to lay the spine items out ([a6c0a57](https://github.com/mbret/prose-reader/commit/a6c0a5793af0f95c13ed2fcb35cfead0cf3f4f3a))

### Bug Fixes

* **core:** inject an enhancer's scoped CSS into the reader's document, with every id replaced ([e38fd2e](https://github.com/mbret/prose-reader/commit/e38fd2e980f77a375c38037590cf3fd5dfe2eebb))
* **core:** replay destroy$ to a subscriber that comes after the destroy ([b22e0f8](https://github.com/mbret/prose-reader/commit/b22e0f873d46058fb9aa27168b81352a76953a12))


## [42.0.0](https://github.com/mbret/prose-reader/compare/v41.0.0...v42.0.0) (2026-11-10)

### ⚠ BREAKING CHANGES

* **core:** `isNavigating$` leaves `NavigationModeController` and
  `ScrollNavigationController`: only the controlled navigator takes time to
  navigate. `NavigationModeController` requires `syncRenderingLayerDisplay()`,
  and `ScrollNavigationController` gains `isActive$`.
* **core:** `reader.spineItemsObserver.itemResize$` is removed. Observe
  `item.element` with a `ResizeObserver` to follow the size of a spine item.
* **core:** `ScrollNavigationController.scrollNotMadeByReader$` emits
  the scroll offsets of each move, a `ScrollPosition`, not the scroll event.
* **core:** `ScrollNavigationController.userScroll$` is now
  `scrollNotMadeByReader$`. `ControlledNavigationController.layout$` and the
  optional `layout$` of `NavigationModeController` are removed, and
  `NavigationModeController` requires `displaySurfaceWhileActive()`.
  `ScrollNavigationController.isNavigating$` is always `false`: the scroll of a
  navigation is over when `navigate` returns.
* **core:** `SpineItemsObserver` no longer extends `DestroyableClass`:
  its `destroy()` and `destroy$` are removed.

### Bug Fixes

* **core:** count a slow scroll as the user's, and end a scroll when the mode changes ([d80c9bf](https://github.com/mbret/prose-reader/commit/d80c9bfc053f950c47968ad4866dfa05fe16d329))
* **core:** keep the page a scroll reached when the page turn mode changes during it ([bcde6f8](https://github.com/mbret/prose-reader/commit/bcde6f898d36807d97f87fb28e6f64156c8566fb))
* **core:** tell the user's scrolls from the reader's own by where the scroll element is ([4ab6dec](https://github.com/mbret/prose-reader/commit/4ab6decf25b13f26f79e00f21cdc28120a77063f)), references [#571](https://github.com/mbret/prose-reader/issues/571)

### Code Refactoring

* **core:** drop the destroy lifecycle of the spine items observer ([347450d](https://github.com/mbret/prose-reader/commit/347450da77083275e25e5ff8491ab672193f8d34))
* **core:** remove the item resize stream of the spine items observer ([94df441](https://github.com/mbret/prose-reader/commit/94df44143d10538afe26c90215f34c0199fd546a))


## [41.0.0](https://github.com/mbret/prose-reader/compare/v40.0.0...v41.0.0) (2026-11-10)

### ⚠ BREAKING CHANGES

* **core:** getResource returns an Observable of URL, Response or
  undefined. The { custom: true; data: unknown } resource is removed.

### Bug Fixes

* **core:** keep the page of an item whose node pages are unknown ([d6ac9d2](https://github.com/mbret/prose-reader/commit/d6ac9d23412fe0912cbb040253fda793d0c2afb2))
* **core:** lay out a spine of any length without growing the call stack ([5eca85d](https://github.com/mbret/prose-reader/commit/5eca85d1f4d83ca92ae397b27e3a91e3ebfc0208)), references [#718](https://github.com/mbret/prose-reader/issues/718)
* **core:** lay the book out again after a font weight change ([7e5d849](https://github.com/mbret/prose-reader/commit/7e5d849db12a7b5b835f427a8b78dba66990adf0))
* **core:** restore to the reading position after a layout that keeps a chapter's size ([6ee33b3](https://github.com/mbret/prose-reader/commit/6ee33b32d1b728392bdb060601d322105bb0f772)), closes [#689](https://github.com/mbret/prose-reader/issues/689)
* **core:** tell a page's element anchor apart where the anchor is made ([e022ba9](https://github.com/mbret/prose-reader/commit/e022ba9ae1eea77bbb6c89ccc07104072ec3665b))

### Code Refactoring

* **core:** drop the custom resource of getResource ([619767f](https://github.com/mbret/prose-reader/commit/619767f8f193aebfbcc246c4e8a958b66130f97f))


## [40.0.0](https://github.com/mbret/prose-reader/compare/v39.0.0...v40.0.0) (2026-11-05)

### ⚠ BREAKING CHANGES

* **core:** `reader.viewport.hasResizedSinceLayout()` is renamed
  `hasNewSizeSinceLayout()`, and is false while the viewport has no size.
  A reader whose viewport has no size neither lays out, navigates, nor
  loads until it has one: a test in jsdom or happy-dom stubs its size.
* **core:** SettingsManager.getDefaultSettings() is protected. Read
  the defaults from settings.defaults instead, such as
  reader.gestures.settings.defaults.

### Features

* **core:** expose each setting's declared default as settings.defaults ([77fa1fc](https://github.com/mbret/prose-reader/commit/77fa1fc3dd77c583a61af211f97811052ff201a5))

### Bug Fixes

* **core:** forward a hidden frame's pointer events at finite coordinates ([f88b7db](https://github.com/mbret/prose-reader/commit/f88b7dbc7abb86cd803a4034e49eebac9ceb081d))
* **core:** hold a navigation while the viewport has no size ([fb947c7](https://github.com/mbret/prose-reader/commit/fb947c7c5ab7b284a6c4bdf65ba05e90f0711927))
* **core:** keep the last layout while the viewport has no size ([87266bf](https://github.com/mbret/prose-reader/commit/87266bf82446468fbaec55f7e477f71e0f887682)), closes [#684](https://github.com/mbret/prose-reader/issues/684)


## [39.0.0](https://github.com/mbret/prose-reader/compare/v38.0.1...v39.0.0) (2026-11-04)

### Bug Fixes

* **core:** load a chapter once its stylesheets and the fonts its text uses are in ([502fae4](https://github.com/mbret/prose-reader/commit/502fae4c05d604537212a53babdb24c0e8f67121)), closes [#593](https://github.com/mbret/prose-reader/issues/593)
* **core:** make a lazy image with only a srcset eager, and wait for it ([972c1de](https://github.com/mbret/prose-reader/commit/972c1de61e2923398fbbf3da91b029eb1cb13f54))
* **core:** stop waiting for a font that is not in after 5 seconds ([a71156b](https://github.com/mbret/prose-reader/commit/a71156b587d314093a8f0a41d63ceb73204d0770))
* **core:** wait for a chapter's lazy images when it loads by url ([2ae83e0](https://github.com/mbret/prose-reader/commit/2ae83e0c7922b3f8f24b7652796100b2f066dd90))


## [38.0.1](https://github.com/mbret/prose-reader/compare/v38.0.0...v38.0.1) (2026-11-03)

### Bug Fixes

* **core:** load the chapters a zoomed scrolled book shows ([5d492a7](https://github.com/mbret/prose-reader/commit/5d492a751d69bfe2c8e22a4d9db0c4bd1ab16e87))
* **core:** measure where a transform takes the viewport for its visible slice ([cfa6013](https://github.com/mbret/prose-reader/commit/cfa601341426ea191503ba0c0adde16becd6caee))


## [38.0.0](https://github.com/mbret/prose-reader/compare/v37.0.0...v38.0.0) (2026-11-02)

### Bug Fixes

* **core:** keep pagination settled and the loader measuring through a later chapter's layout ([13c62e9](https://github.com/mbret/prose-reader/commit/13c62e9817d894922e83aabbea3a33008a0cf1b7))
* **core:** wait for the layout of every item the loader shows ([d6917f5](https://github.com/mbret/prose-reader/commit/d6917f5aa7c0903fe83a8feddd966820548f9171))


## [37.0.0](https://github.com/mbret/prose-reader/compare/v36.0.0...v37.0.0) (2026-11-02)

### ⚠ BREAKING CHANGES

* **core:** `reader.theme` (`set`, `get`, `$.theme$`) and the
  `ThemeEnhancerOutput` type are removed. Use `reader.settings` instead.
* **core:** `reader.zoom.enter()` no longer takes `element`. It had
  no effect, so remove it from the calls that pass it.

### Features

* **core:** make the theme a reader setting ([e02ffbf](https://github.com/mbret/prose-reader/commit/e02ffbfe3ed86e6f1049e6a12b535545966b1f25))

### Bug Fixes

* **core:** know where a page turn or a cfi lands while a later chapter's layout is pending ([fa3e776](https://github.com/mbret/prose-reader/commit/fa3e776a14f37972d80ebb76a45b3cd187d41991))

### Code Refactoring

* **core:** drop the element option of the zoom ([c8e782b](https://github.com/mbret/prose-reader/commit/c8e782b2c34b38db469c57703e99cadb7fcea671))


## [36.0.0](https://github.com/mbret/prose-reader/compare/v35.0.1...v36.0.0) (2026-10-29)

### ⚠ BREAKING CHANGES

* **core:** `SettingsInterface` and `SettingsManager` no longer have
  `_prepareUpdate`, and `reader.settings.values$` no longer emits for an
  update that changes nothing.
* **core:** give the spine a state, with its element and the first item awaiting layout
* **core:** reader.settings keeps only the settings core and its
  enhancers declare, so an option or an update naming any other key is
  left out. An enhancer that keeps settings in reader.settings adds them
  with reader.settings.extend(defaults, options). A SettingsManager
  subclass returns a default for every key from getDefaultSettings,
  undefined for an optional one.
* **core:** SettingsInterface loses _inputSettings and
  _outputSettings, and SettingsManager loses _settings$. A SettingsManager
  subclass implements getComputedSettings in place of getOutputSettings,
  returning only the computed settings, and its second type parameter is
  those computed settings. @prose-reader/shared no longer exports
  shallowMergeIfDefined.
* **core:** the spine layout lifecycle, reader.spine.pages.spineLayout.lifecycle$,
  emits objects instead of stage names: { stage: "requested",
  firstItemIndexAwaitingLayout } then { stage: "laidOut" }.
  reader.spine.isLayoutCurrent$ and isLayoutCurrent, internal in the last
  release, give way to firstItemIndexAwaitingLayout$,
  firstItemIndexAwaitingLayout and isLayoutCurrentFor(), which are public.

### Features

* **core:** add an enhancer's settings with reader.settings.extend ([2c82c64](https://github.com/mbret/prose-reader/commit/2c82c64833fe115d0e42efa1c136231050b46bd7))

### Bug Fixes

* **core:** end every settings subscriber on an update made on an emission ([be313fd](https://github.com/mbret/prose-reader/commit/be313fd1eb69be9f0633372bfeecef9b4d93a133))
* **core:** export SpineLayoutLifecycleEvent from the package ([1eaafb3](https://github.com/mbret/prose-reader/commit/1eaafb3cb0c4a60c773c5a609b9a5e7e6c21b355))
* **core:** keep a default over a setting given as undefined ([818c6f8](https://github.com/mbret/prose-reader/commit/818c6f80cfe2c9aebfe3ea7be31c1f94bff53f0d))
* **core:** keep the enhancers' settings in the reader's settings manager ([e8e29ca](https://github.com/mbret/prose-reader/commit/e8e29ca7c4e01b8cbddf47f05901a700986bf12a))

### Code Refactoring

* **core:** give the spine a state, with its element and the first item awaiting layout ([28efcd4](https://github.com/mbret/prose-reader/commit/28efcd41a9ed7dca52617cdb444b87667fea270a))
* **core:** track which items a pending layout can change ([fd97b2d](https://github.com/mbret/prose-reader/commit/fd97b2dde0837075ca22b9d9ed0791236fb37eb2)), references [#595](https://github.com/mbret/prose-reader/issues/595)
* **core:** type extend from its receiver and merge the computed settings in the base ([72a65d1](https://github.com/mbret/prose-reader/commit/72a65d1e7fdb73f94c465d50ae4149e86a0cf577))


## [35.0.0](https://github.com/mbret/prose-reader/compare/v34.0.0...v35.0.0) (2026-10-28)

### Bug Fixes

* **core:** complete a located resource when the reader is destroyed before the locator sets up ([9777e93](https://github.com/mbret/prose-reader/commit/9777e93f763c2d101de0f44a53d96fce58cbea62))
* **core:** count a chapter as loaded once its pictures have loaded ([f9cea4e](https://github.com/mbret/prose-reader/commit/f9cea4e5698f1bad9b66081530eea8afa53d71a9))
* **core:** guard the locator's locate method against destroy itself ([7aed056](https://github.com/mbret/prose-reader/commit/7aed0563b9d2c7a0c614d51b0fd92f9fcd064601))


## [34.0.0](https://github.com/mbret/prose-reader/compare/v33.0.0...v34.0.0) (2026-10-24)

### ⚠ BREAKING CHANGES

* **core:** the reader no longer exposes its spine items loader,
  `reader.spine.spineItemsLoader` in 32.x. Call
  `reader.keepSpineItemLoaded(spineItem)` for each spine item instead of
  its `forceOpen(spineItems)`: it takes an index, an id or a SpineItem,
  and its release releases once however many times it is called.
  `reader.destroy()` destroys the loader.

### Bug Fixes

* **core:** complete navigationAgainstCurrentLayout$ when the reader is destroyed ([1e6d55e](https://github.com/mbret/prose-reader/commit/1e6d55e744429306bd0ee5b582c59459e9b16f7a))
* **core:** complete the items observer's streams when the reader is destroyed ([9edabc2](https://github.com/mbret/prose-reader/commit/9edabc2f8a9c6f0b63080caba09f8a040f1aca11))
* **core:** release the container's listeners when the reader is destroyed ([f2f9191](https://github.com/mbret/prose-reader/commit/f2f9191594b2636982c9ae3f8fbba461462c2d49))
* **core:** stop a located resource's consolidation when the reader is destroyed ([97ffe0e](https://github.com/mbret/prose-reader/commit/97ffe0e057d2efd340491a3238f410f513410887))
* **core:** stop the spine's layout work when the reader is destroyed ([a05c988](https://github.com/mbret/prose-reader/commit/a05c9882ccacb9d00133a5bdfca009b528e37f79))
* **core:** void the navigation being reported when a subscriber requests a layout ([a0f89f0](https://github.com/mbret/prose-reader/commit/a0f89f0d8f38631249014e4c71c239e927a9c255))

### Performance Improvements

* **core:** lay out the spine from the first chapter a load affects ([8d8fdb5](https://github.com/mbret/prose-reader/commit/8d8fdb59455272b93600b736d3e5585de4ac3865))

### Code Refactoring

* **core:** replace reader.spineItemsLoader with reader.keepSpineItemLoaded() ([2c40b04](https://github.com/mbret/prose-reader/commit/2c40b04d4d2996a02bbaa01e068b56adf208be93))


## [33.0.0](https://github.com/mbret/prose-reader/compare/v32.0.0...v33.0.0) (2026-10-23)

### ⚠ BREAKING CHANGES

* **core:** `reader.spine.spineItemsLoader` is now
  `reader.spineItemsLoader`. `reader.context.bridgeEvent` no longer carries
  `navigation$`, `position$` and `pagination$`, nor their subjects: read
  `reader.navigation.navigation$`, `reader.navigation.position$` and
  `reader.pagination.state$`. The `Spine` constructor no longer takes a
  `Pagination`.

### Features

* **core:** export the background each theme paints ([15777de](https://github.com/mbret/prose-reader/commit/15777ded1e157612a81f21f251b3d66022170ecb))

### Code Refactoring

* **core:** let the navigator own which navigation holds on the current layout ([0c102de](https://github.com/mbret/prose-reader/commit/0c102dee8e542a4fbcdadca0f85bde4d1569d262)), closes [#596](https://github.com/mbret/prose-reader/issues/596)


## [32.0.0](https://github.com/mbret/prose-reader/compare/v31.0.0...v32.0.0) (2026-10-21)

### Bug Fixes

* **core:** measure the preload window from the navigation restored onto the current layout ([b993200](https://github.com/mbret/prose-reader/commit/b993200caf3aaa784c545c6f86b42f991b253e31))
* **core:** preload the chapters around a position only once the layout is current ([197e0b3](https://github.com/mbret/prose-reader/commit/197e0b3ac2abfc4bdcc360e0553fcbbca0f6b10b))


## [31.0.0](https://github.com/mbret/prose-reader/compare/v30.3.0...v31.0.0) (2026-10-21)

### ⚠ BREAKING CHANGES

* **core:** `reader.spine.isLayoutCurrent$` and
  `reader.spine.isLayoutCurrent` are no longer in the published types. Read
  `reader.pagination.state.isSettled` instead, which is only true over a
  current layout.

### Bug Fixes

* **core:** paint the reader and its loading placeholder with the theme ([90afe98](https://github.com/mbret/prose-reader/commit/90afe983152acd7879b9cd10dee50379dfdb0c9b))
* **core:** stop theming pre-paginated documents when the theme changes ([0687ed6](https://github.com/mbret/prose-reader/commit/0687ed6efb8fe8ee1956d64339da4de83fb2395d))

### Code Refactoring

* **core:** keep the spine's layout currency out of the published types ([81c28eb](https://github.com/mbret/prose-reader/commit/81c28eb02180505ce2dd0baed7a6463ef4555d64))


## [30.2.0](https://github.com/mbret/prose-reader/compare/v30.1.2...v30.2.0) (2026-10-20)

### Features

* **core:** give a spine item's loaded document ([689e50d](https://github.com/mbret/prose-reader/commit/689e50d7dd3b4a04ca32e5ab38c9e70ea370aee9))

### Bug Fixes

* **core:** end a spine item's loaded document when it is destroyed ([269edce](https://github.com/mbret/prose-reader/commit/269edceb827dcb4f3e502f0779273e1ee72f134b))
* **core:** resolve a cfi only into its item's loaded document ([9968556](https://github.com/mbret/prose-reader/commit/9968556d4d0c00c7f8cb2c4e634e5d19a52476e5)), closes [#499](https://github.com/mbret/prose-reader/issues/499)


## [30.1.1](https://github.com/mbret/prose-reader/compare/v30.1.0...v30.1.1) (2026-10-19)

**Note:** Version bump only for package @prose-reader/core





## [30.0.0](https://github.com/mbret/prose-reader/compare/v29.0.0...v30.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/core





## [29.0.0](https://github.com/mbret/prose-reader/compare/v28.2.0...v29.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/core





## [28.0.0](https://github.com/mbret/prose-reader/compare/v27.0.0...v28.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/core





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

**Note:** Version bump only for package @prose-reader/core





## [25.0.1](https://github.com/mbret/prose-reader/compare/v25.0.0...v25.0.1) (2026-10-10)

**Note:** Version bump only for package @prose-reader/core





## [25.0.0](https://github.com/mbret/prose-reader/compare/v24.0.0...v25.0.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/core





## [24.0.0](https://github.com/mbret/prose-reader/compare/v23.0.0...v24.0.0) (2026-09-27)

### ⚠ BREAKING CHANGES

* **core:** `DocumentRenderer` no longer has `setDocumentContainer()`
  or `detach()`. A custom renderer returns its document's element from
  `onCreateDocument()`, which becomes `documentContainer`, and no longer
  detaches it in `onUnload()`: `DocumentRenderer` removes it from the dom
  once `onUnload()` has run.

### Bug Fixes

* **core:** let the renderer's lifecycle own its document container ([45f80eb](https://github.com/mbret/prose-reader/commit/45f80ebb33e76a08966344f82f6b8d452aadde6b))


## [23.0.0](https://github.com/mbret/prose-reader/compare/v22.0.2...v23.0.0) (2026-09-27)

### ⚠ BREAKING CHANGES

* **core:** `SpineItemState.error` and a renderer's `error` are renamed
  `loadError`.
* **core:** `SpineItemState.isLoaded` and `isError` are replaced by
  `loadStatus: DocumentLoadStatus`, `"idle" | "loading" | "loaded" |
  "unloading" | "error"`: `isLoaded` is `loadStatus === "loaded"` and `isError`
  is `loadStatus === "error"`. A renderer's `state` is renamed `loadStatus`.
  `SpineItemsObserver.itemLoad$`, `itemUnload$` and `itemLoadFailure$` are
  replaced by `itemLoadStatusChange$`, emitting `{ item, loadStatus }`.
  `SpineItem.loaded$` and `unloaded$`, and `DocumentRenderer.loaded$`,
  `unloaded$` and `isLoaded$`, are removed: watch `loadStatus` instead.
* **core:** `SpineItemState` and a renderer's state are unions on
  `loadStatus`: `loadError` is `undefined` unless `loadStatus` is `error`.

### Bug Fixes

* **core:** deliver load status changes as they happen, and defer only the layout ([73f3721](https://github.com/mbret/prose-reader/commit/73f37215a73bf549948375b3b089bbb5d29809da))
* **core:** lay out after a load status reaches every subscriber, on load ends only ([6a299d2](https://github.com/mbret/prose-reader/commit/6a299d2ed23a55c1300f07947b62b534f574b100))

### Code Refactoring

* **core:** hold a load error only with the error status, and test the selection and writing mode ([b4be71c](https://github.com/mbret/prose-reader/commit/b4be71c73ce9a119e983b3f3cd0d443d7d8ae571))
* **core:** name the reason a load failed loadError, and what ends a load ([002f4d8](https://github.com/mbret/prose-reader/commit/002f4d8d3607b2f09b2bd27998a945ed5d980c42))
* **core:** one load status for a spine item, not two flags and three streams ([a5656f8](https://github.com/mbret/prose-reader/commit/a5656f88e63d42ab8bc20b655c3a24588942c003))


## [22.0.2](https://github.com/mbret/prose-reader/compare/v22.0.1...v22.0.2) (2026-09-27)

### Bug Fixes

* **core:** hold one document at a time in a renderer ([bb20d76](https://github.com/mbret/prose-reader/commit/bb20d7624291f81bbcd05cd641d5671f0970c78b)), closes [#497](https://github.com/mbret/prose-reader/issues/497)
* **core:** release on destroy while the renderer's state is still observed ([f74ff11](https://github.com/mbret/prose-reader/commit/f74ff11de42cf44d86bb900de70b3cac2bd8b313))


## [22.0.1](https://github.com/mbret/prose-reader/compare/v22.0.0...v22.0.1) (2026-09-27)

### Bug Fixes

* **core:** load the picture of an SVG image in a document loaded from a blob ([8729c53](https://github.com/mbret/prose-reader/commit/8729c535c7517a25edf64c18da7ac32b59ffa9e8)), closes [#408](https://github.com/mbret/prose-reader/issues/408)


## [22.0.0](https://github.com/mbret/prose-reader/compare/v21.0.2...v22.0.0) (2026-09-27)

### ⚠ BREAKING CHANGES

* **navigation:** `ReadingPosition.state` is replaced by
  `ReadingPosition.status`, `"pending" | "success"`: `"final"` is `"success"`,
  and `"standIn"` and `"targetPlace"` are `"pending"`. A pending value stands in
  at its spine item's start when `reader.cfi.isRootCfi` says its cfi names only
  the item. A navigation entry's `anchor` is an `InternalNavigationAnchor`,
  which keeps `state`.
* **core:** `ReadingPosition.status` gains `"error"`: the navigation's
  spine item failed to load, and the value stays until the next navigation.
  `load()` no longer retries a renderer or spine item in error: it loads
  again after `unload()`. `isSettled` pagination results can describe an item
  in error.

### Features

* **core:** end a navigation into a spine item that fails to load in error ([0a4d495](https://github.com/mbret/prose-reader/commit/0a4d49549a47fac5571d1337d78ff0a5dd87d721))
* **navigation:** say whether the reading position is found, not how much of it ([ed9312b](https://github.com/mbret/prose-reader/commit/ed9312bef94276f44ebeb43163fa06f9d84ad3df))


## [21.0.2](https://github.com/mbret/prose-reader/compare/v21.0.1...v21.0.2) (2026-09-27)

### Bug Fixes

* **navigation:** measure an element without text from the offset in it ([1f49c1e](https://github.com/mbret/prose-reader/commit/1f49c1ef504a49e2e55b5861098ecb708ea9457c))
* **navigation:** place the boundary after an element's last child where its contents end ([12fe453](https://github.com/mbret/prose-reader/commit/12fe4530e36770a1028e37674489ba74d94f2326))


## [21.0.1](https://github.com/mbret/prose-reader/compare/v21.0.0...v21.0.1) (2026-09-27)

### Bug Fixes

* **core:** keep a failed load in the renderer's state, not in its streams ([16512cb](https://github.com/mbret/prose-reader/commit/16512cbc52abf05bd63362a1f6c0e9d17a766a07))
* **core:** release what a failed load created only once ([c2f5c30](https://github.com/mbret/prose-reader/commit/c2f5c30fc8a5c698de3a25f6287bd468c88efe98))


## [21.0.0](https://github.com/mbret/prose-reader/compare/v20.0.1...v21.0.0) (2026-09-27)

### Bug Fixes

* **navigation:** find the page holding text at the left edge of its document ([e4d68fc](https://github.com/mbret/prose-reader/commit/e4d68fc11ab812cd383eaffd244dc23afd5573ca))
* **navigation:** place a node that isn't rendered where the content after it is ([6d5cbd5](https://github.com/mbret/prose-reader/commit/6d5cbd5f66a3d050421298ba34a46d48a7bc2dda))
* **navigation:** release the lock of a pan stopped while it takes it ([1ce57d0](https://github.com/mbret/prose-reader/commit/1ce57d05bf343be3e857453b3abe2bb266a2acda))


## [20.0.1](https://github.com/mbret/prose-reader/compare/v20.0.0...v20.0.1) (2026-09-26)

### Bug Fixes

* **navigation:** move the reading position once a locked navigation lands ([6baa902](https://github.com/mbret/prose-reader/commit/6baa902b824416f0d5105cc648d7c1a6d3dfcf26)), references [#392](https://github.com/mbret/prose-reader/issues/392) [#392](https://github.com/mbret/prose-reader/issues/392)


## [20.0.0](https://github.com/mbret/prose-reader/compare/v19.0.0...v20.0.0) (2026-09-26)

### ⚠ BREAKING CHANGES

* **navigation:** `ReadingPosition.isFinal` is replaced by
  `ReadingPosition.state`, `"standIn" | "targetPlace" | "final"`;
  `isFinal` is `state === "final"`. The `NavigationAnchor` type is removed:
  a navigation entry's `anchor` is a `ReadingPosition`.

### Features

* **navigation:** give the reading position its state, not only whether it is final ([9f6afe2](https://github.com/mbret/prose-reader/commit/9f6afe280418245824b69ac6fbf0c47fe3ebb887))


## [19.0.0](https://github.com/mbret/prose-reader/compare/v18.0.0...v19.0.0) (2026-09-26)

### ⚠ BREAKING CHANGES

* **navigation:** a navigation to a cfi reports its chapter's start as the
  reading position until the chapter is loaded, rather than the cfi as asked.
  A cfi whose path leads to nothing in its chapter, or into a spine item
  without a document, is reported as the page it lands on.

### Bug Fixes

* **navigation:** report where the reader is, the same way for every target ([97ba59f](https://github.com/mbret/prose-reader/commit/97ba59fea40adfc27035c425f5c8d810605c1b2c)), closes [#465](https://github.com/mbret/prose-reader/issues/465)


## [18.0.0](https://github.com/mbret/prose-reader/compare/v17.0.4...v18.0.0) (2026-09-26)

### ⚠ BREAKING CHANGES

* **navigation:** ReadingPosition gains `isFinal`, which code building one
  must set. readingPosition$ emits once more when a value becomes final, even
  with the same cfi and progress.

### Features

* **navigation:** say whether the reading position is final ([49ed7f2](https://github.com/mbret/prose-reader/commit/49ed7f222bf217117cf3fae89733245b1af51f44))

### Bug Fixes

* **navigation:** stop a selector waiting for a document its item never gets ([e697b87](https://github.com/mbret/prose-reader/commit/e697b879f2bb6f9061e5e3d2b8a1290c324f90f1))


## [17.0.3](https://github.com/mbret/prose-reader/compare/v17.0.2...v17.0.3) (2026-09-26)

**Note:** Version bump only for package @prose-reader/core





## [17.0.2](https://github.com/mbret/prose-reader/compare/v17.0.1...v17.0.2) (2026-09-26)

**Note:** Version bump only for package @prose-reader/core





## [17.0.1](https://github.com/mbret/prose-reader/compare/v17.0.0...v17.0.1) (2026-09-26)

**Note:** Version bump only for package @prose-reader/core





## [17.0.0](https://github.com/mbret/prose-reader/compare/v16.0.1...v17.0.0) (2026-09-26)


### ⚠ BREAKING CHANGES

* **cfi:** parse throws for strings it used to read in part, such as
a cfi with text after its closing parenthesis or without one, or with a
step or an offset missing its number.
* **navigation:** a navigation to a spine item the book does not have is
ignored rather than clamped to its first or last item, and a navigation
to an empty cfi is ignored rather than going to the first item.

### Bug Fixes

* **cfi:** throw for a string that is only partly a cfi ([a071e27](https://github.com/mbret/prose-reader/commit/a071e27d351cd807139fd9bfa9a0644a95c6dfef))
* **navigation:** ignore a navigation whose target names nothing in the book ([5203b99](https://github.com/mbret/prose-reader/commit/5203b99cab0cf2564a369e3dfa5c121d50534317)), closes [#465](https://github.com/mbret/prose-reader/issues/465)



## [16.0.0](https://github.com/mbret/prose-reader/compare/v15.0.1...v16.0.0) (2026-09-26)


### ⚠ BREAKING CHANGES

* **navigation:** reader.navigation.readingPosition$ emits
{ cfi, percentageEstimateOfBook } instead of the cfi, and the
readingPosition of @prose-reader/react-native's ReaderState follows it.

### Features

* **navigation:** report how far into the book the reading position is ([bd3971f](https://github.com/mbret/prose-reader/commit/bd3971fa3bf1730bad14c6d7fcbc38afcbe64bed))


### Bug Fixes

* **core:** keep progression estimates within the book whatever the weights ([fca46fa](https://github.com/mbret/prose-reader/commit/fca46fa5fa85b4abc2b32b0d69b5307e82b5d057))
* **navigation:** take a target's progression from the page holding it ([e3b5681](https://github.com/mbret/prose-reader/commit/e3b5681e09b4d5e70b5e90a1b753818fbb4a01c7))



## [15.0.1](https://github.com/mbret/prose-reader/compare/v15.0.0...v15.0.1) (2026-09-26)

**Note:** Version bump only for package @prose-reader/core





## [15.0.0](https://github.com/mbret/prose-reader/compare/v14.1.0...v15.0.0) (2026-09-26)


### ⚠ BREAKING CHANGES

* **core:** `shouldUseSpreadModeForViewport` is removed from
`@prose-reader/core`. Call `reader.viewport.wouldSpreadAt(size)` instead,
which reads the book and the `spreadMode` setting from the reader.
`Context.update` accepts only `rootElement` and `hasVerticalWriting`.

### Features

* **core:** ask the reader about spreads instead of free functions ([33d9b41](https://github.com/mbret/prose-reader/commit/33d9b41e4f28beb762d53da58fdeb296a97872f9))


### Bug Fixes

* **deps:** declare the rxjs versions each package needs ([1b31ae0](https://github.com/mbret/prose-reader/commit/1b31ae0031a7d1eb6b2d914dbbc70ebd8c88b9d1))
* **deps:** raise the rxjs floor to 7.5.5, the first to export its types ([eecd5af](https://github.com/mbret/prose-reader/commit/eecd5af26db5fb1c999b7f1012c11ae286206288))



## [14.0.0](https://github.com/mbret/prose-reader/compare/v13.0.5...v14.0.0) (2026-09-25)


### ⚠ BREAKING CHANGES

* **core:** the `cfi` option of `createReader` is removed. Pass
`target: { type: "cfi", value: cfi }` instead. `ReaderLoadOptions` of
`@prose-reader/react-native` takes `target` in place of `cfi` the same way.

### Features

* **core:** open the reader at any navigation target ([370d3c2](https://github.com/mbret/prose-reader/commit/370d3c2a1cd5017f9b4fb38d70bf31ed44306e79))



## [13.0.5](https://github.com/mbret/prose-reader/compare/v13.0.4...v13.0.5) (2026-09-25)


### Bug Fixes

* **core:** open at the initial cfi without reporting the start of the book ([fd1ea00](https://github.com/mbret/prose-reader/commit/fd1ea00a6d7e8384d1f73a0090ec8c1f26ac1ef9))



## [13.0.4](https://github.com/mbret/prose-reader/compare/v13.0.3...v13.0.4) (2026-09-25)

**Note:** Version bump only for package @prose-reader/core





## [13.0.2](https://github.com/mbret/prose-reader/compare/v13.0.1...v13.0.2) (2026-09-25)


### Bug Fixes

* **gestures:** make the drag listener the only thing stopping the browser's own drag ([a9e23d7](https://github.com/mbret/prose-reader/commit/a9e23d756c671bee2ea7fa08c2f296bb47485928))



## [13.0.1](https://github.com/mbret/prose-reader/compare/v13.0.0...v13.0.1) (2026-09-25)

**Note:** Version bump only for package @prose-reader/core





## [13.0.0](https://github.com/mbret/prose-reader/compare/v12.0.0...v13.0.0) (2026-09-25)


### ⚠ BREAKING CHANGES

* **navigation:** the core `NavigationTarget` no longer has `url`; the reader
`createReader` returns still takes it, through the url enhancer. `node` is a
new target type. After `goToUrl` to an element, the reading position is that
element's cfi rather than the first character of its page. A url outside the
book is ignored instead of going to the first item.

### Bug Fixes

* **navigation:** keep a selector waiting for its document without an anchor ([f6a33d4](https://github.com/mbret/prose-reader/commit/f6a33d463608f3b5090932214de0c725f28b6a4f))
* **navigation:** state what a selector may assume, and survive one that throws ([7ac3133](https://github.com/mbret/prose-reader/commit/7ac3133d92248ff38ddf10cd99accef404506f74))


### Code Refactoring

* **navigation:** move url navigation into a core enhancer, on a generic node target ([e4b2a22](https://github.com/mbret/prose-reader/commit/e4b2a22155ad652989bfdd87926344da159971b9))



## [12.0.0](https://github.com/mbret/prose-reader/compare/v11.0.0...v12.0.0) (2026-09-24)


### ⚠ BREAKING CHANGES

* **navigation:** UserNavigationEntry.direction is removed, and
InternalNavigationEntry.directionFromLastNavigation no longer includes
"anchor".

### Bug Fixes

* **core:** keep a forwarded pointer event's button, pointer and modifier keys ([aed8733](https://github.com/mbret/prose-reader/commit/aed873386471eef52a57d4a80ee90a9c9de035e5)), closes [#240](https://github.com/mbret/prose-reader/issues/240) [#240](https://github.com/mbret/prose-reader/issues/240)


### Code Refactoring

* **navigation:** resolve targets in one step, in a fixed consolidation order ([#436](https://github.com/mbret/prose-reader/issues/436)) ([912b9a3](https://github.com/mbret/prose-reader/commit/912b9a3966cde3ed5835d9a2ca736785308f73cf))



## [11.0.0](https://github.com/mbret/prose-reader/compare/v10.0.0...v11.0.0) (2026-09-24)


### ⚠ BREAKING CHANGES

* **navigation:** ask for one typed target per navigation (#434)

### Code Refactoring

* **navigation:** ask for one typed target per navigation ([#434](https://github.com/mbret/prose-reader/issues/434)) ([62b9d52](https://github.com/mbret/prose-reader/commit/62b9d5220546533c4d2eb29037d74533c6d4c033))



## [10.0.0](https://github.com/mbret/prose-reader/compare/v9.0.0...v10.0.0) (2026-09-24)


### ⚠ BREAKING CHANGES

* **layout:** the `spreadMode` setting is now `"auto" | "always" |
"never"`, defaulting to `"auto"`, instead of a boolean. `"always"` still shows
no spread for a book whose `rendition:spread` is `none`, which the EPUB
specification forbids, or whose `rendition:flow` is `scrolled-continuous`. The
`computedSpreadMode` computed setting is removed: read what the reader shows
from `reader.viewport.value.isSpread`, or follow it with
`reader.viewport.watch("isSpread")`. `shouldEnableSpreadModeForViewport` and
`shouldUseComputedSpreadModeForViewport` are replaced by
`shouldUseSpreadModeForViewport`, which takes the setting. react-reader's
`wouldRotationUseComputedSpreadMode` is renamed
`wouldRotationUseSpreadMode` and takes the setting too.

### Bug Fixes

* **layout:** decide spread mode in the viewport's layout, so a resize that switches it lays out once ([#398](https://github.com/mbret/prose-reader/issues/398)) ([260c332](https://github.com/mbret/prose-reader/commit/260c33205f9ef066515b8044856bd88bf325bcff))



## [9.0.0](https://github.com/mbret/prose-reader/compare/v8.0.1...v9.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/core





## [8.0.1](https://github.com/mbret/prose-reader/compare/v8.0.0...v8.0.1) (2026-09-24)

**Note:** Version bump only for package @prose-reader/core





## [8.0.0](https://github.com/mbret/prose-reader/compare/v7.0.4...v8.0.0) (2026-09-24)


### ⚠ BREAKING CHANGES

* **navigation:** `paginationBeginCfi` is removed from navigation entries and
`"pagination"` from `triggeredBy`; `navigation$` emits every restoration;
`EnhancerPaginationInto` is renamed `EnhancerPaginationInfo`.

### Code Refactoring

* **navigation:** derive the reading position and resolve pagination on navigations only ([#392](https://github.com/mbret/prose-reader/issues/392)) ([5f34d62](https://github.com/mbret/prose-reader/commit/5f34d624bbc63ad28dbf4d23f4edc07699ba2485)), closes [#390](https://github.com/mbret/prose-reader/issues/390)



## [7.0.4](https://github.com/mbret/prose-reader/compare/v7.0.3...v7.0.4) (2026-09-24)


### Bug Fixes

* **core:** stop a link the browser never fetches from holding its chapter ([#406](https://github.com/mbret/prose-reader/issues/406)) ([aaa698d](https://github.com/mbret/prose-reader/commit/aaa698da564939f3ce4b221927ade2f6290367b4)), closes [#400](https://github.com/mbret/prose-reader/issues/400)



## [7.0.3](https://github.com/mbret/prose-reader/compare/v7.0.2...v7.0.3) (2026-09-24)

**Note:** Version bump only for package @prose-reader/core





## [7.0.2](https://github.com/mbret/prose-reader/compare/v7.0.1...v7.0.2) (2026-09-24)


### Bug Fixes

* **zoom:** lay the reader out when zooming instead of only re-measuring the viewport ([#399](https://github.com/mbret/prose-reader/issues/399)) ([4e0fe57](https://github.com/mbret/prose-reader/commit/4e0fe57358bd7446dfc7e0e539744795635ecfaf))



## [7.0.1](https://github.com/mbret/prose-reader/compare/v7.0.0...v7.0.1) (2026-09-23)


### Bug Fixes

* **layout:** stop laying out after every settings change, and lay out for the settings that move the pages ([#387](https://github.com/mbret/prose-reader/issues/387)) ([c1808cf](https://github.com/mbret/prose-reader/commit/c1808cfdbf94f1894cd5c701f7385168bef9561c))



## [7.0.0](https://github.com/mbret/prose-reader/compare/v6.0.0...v7.0.0) (2026-09-23)


### ⚠ BREAKING CHANGES

* **navigation:** `reader.navigation.state$` no longer emits `canTurnLeft`
and `canTurnRight`.

### Code Refactoring

* **navigation:** drop canTurnLeft and canTurnRight from the navigation state ([#393](https://github.com/mbret/prose-reader/issues/393)) ([b441ae6](https://github.com/mbret/prose-reader/commit/b441ae6c3d4b88d5fdea93dd8183e9d26a68ae57))



## [6.0.0](https://github.com/mbret/prose-reader/compare/v5.0.0...v6.0.0) (2026-09-23)


### ⚠ BREAKING CHANGES

* **pagination:** `EnhancerPaginationInto` is renamed `EnhancerPaginationInfo`.
`ChapterInfo` is now recursive: the toc has no depth limit, and the builder
already produced chains deeper than the four hand-unrolled levels the type
described, through casts.

### Documentation

* **pagination:** document the pagination surface that exists ([#391](https://github.com/mbret/prose-reader/issues/391)) ([46a0e14](https://github.com/mbret/prose-reader/commit/46a0e14adc646ab7e813d0a7550383bd8cd19e89)), closes [#390](https://github.com/mbret/prose-reader/issues/390)



## [5.0.0](https://github.com/mbret/prose-reader/compare/v4.0.2...v5.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/core





## [4.0.1](https://github.com/mbret/prose-reader/compare/v4.0.0...v4.0.1) (2026-09-23)

**Note:** Version bump only for package @prose-reader/core





## [4.0.0](https://github.com/mbret/prose-reader/compare/v3.0.0...v4.0.0) (2026-09-23)


### ⚠ BREAKING CHANGES

* **pagination:** `PagesState` gains `layoutRequest`, which reaches
`reader.layout$` values, and `SpineLayout.layout$` emits the number of
the request it laid out for.

### Bug Fixes

* **pagination:** keep settlement only while the layout is current and the page is ready ([#379](https://github.com/mbret/prose-reader/issues/379)) ([d4059dd](https://github.com/mbret/prose-reader/commit/d4059dd1ffe69315481fca7a23deec87bb4d3c17)), closes [#369](https://github.com/mbret/prose-reader/issues/369)



## [3.0.0](https://github.com/mbret/prose-reader/compare/v2.0.3...v3.0.0) (2026-09-23)


### ⚠ BREAKING CHANGES

* **pagination:** anchor navigation on settled results and drop navigationId (#369)

### Code Refactoring

* **pagination:** anchor navigation on settled results and drop navigationId ([#369](https://github.com/mbret/prose-reader/issues/369)) ([1229ccb](https://github.com/mbret/prose-reader/commit/1229ccb85d7af554a22668275bbd205fe220b4ea))



## [2.0.3](https://github.com/mbret/prose-reader/compare/v2.0.2...v2.0.3) (2026-09-22)

**Note:** Version bump only for package @prose-reader/core





## [2.0.2](https://github.com/mbret/prose-reader/compare/v2.0.1...v2.0.2) (2026-09-22)

**Note:** Version bump only for package @prose-reader/core





## [2.0.0](https://github.com/mbret/prose-reader/compare/v1.374.2...v2.0.0) (2026-09-22)

**Note:** Version bump only for package @prose-reader/core





## [1.374.2](https://github.com/mbret/prose-reader/compare/v1.374.1...v1.374.2) (2026-09-21)

**Note:** Version bump only for package @prose-reader/core
