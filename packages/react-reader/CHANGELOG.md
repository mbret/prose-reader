# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

### Features

* **core:** grow the page margins by the safe area insets the app gives ([c2f53dc](https://github.com/mbret/prose-reader/commit/c2f53dcff40c18031cc303825d32a9ca02bbbd38))


## [52.0.0](https://github.com/mbret/prose-reader/compare/v51.0.0...v52.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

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


## [51.0.0](https://github.com/mbret/prose-reader/compare/v50.1.0...v51.0.0) (2026-12-18)

### Features

* **react-reader:** fit the bottom bar of the quick menu on a phone ([927cba6](https://github.com/mbret/prose-reader/commit/927cba6c51eaa9e37f6db834c6737aa5818c9d57))
* **react-reader:** label the progress in the book as such ([ef1f110](https://github.com/mbret/prose-reader/commit/ef1f110e74a4222fe846986a7d9fe53cfb10baaf))

### Bug Fixes

* **react-reader:** report the bottom bar's size in the next frame ([e1817c4](https://github.com/mbret/prose-reader/commit/e1817c478bde5f059d0c0d05618455e401fa5bdf))


## [50.1.0](https://github.com/mbret/prose-reader/compare/v50.0.0...v50.1.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/react-reader





## [50.0.0](https://github.com/mbret/prose-reader/compare/v49.4.0...v50.0.0) (2026-12-18)

### ⚠ BREAKING CHANGES

* **enhancer-narration:** the narration no longer asks a source about a spine item whose renderer says `mayContainText: false`, such as an image or an audio track. Before, only the speech source skipped such an item. A source of your own that narrates one needs a renderer that says `mayContainText: true` for it.

### Features

* **enhancer-narration:** say when a book has nothing to narrate ([a5979b6](https://github.com/mbret/prose-reader/commit/a5979b64f56ad294542735de7ac208cad533e572))
* **react-reader:** disable the Read aloud button on a book with nothing to narrate ([f9f93bc](https://github.com/mbret/prose-reader/commit/f9f93bcedb16d9e4900b0c2337724700d40e6cf4))

### Bug Fixes

* **react-reader:** keep the menus clear of the notch and the system bars ([42200cf](https://github.com/mbret/prose-reader/commit/42200cffbda5569453d1af703a318d1eafe52b45))


## [49.4.0](https://github.com/mbret/prose-reader/compare/v49.3.0...v49.4.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/react-reader





## [49.3.0](https://github.com/mbret/prose-reader/compare/v49.2.0...v49.3.0) (2026-12-17)

### Features

* **react-reader:** show the chapter title above the page and the progress below it ([ae6fad1](https://github.com/mbret/prose-reader/commit/ae6fad115bb548afdf94e8d6afad77a6a6de9e8a))


## [49.2.0](https://github.com/mbret/prose-reader/compare/v49.1.0...v49.2.0) (2026-12-17)

### Features

* **react-reader:** show the Read aloud controls from a button of the toolbar ([a700e31](https://github.com/mbret/prose-reader/commit/a700e315d7d5d26cd973a92843104d23e53a5692))
* **react-reader:** show what an icon button is for in a tooltip ([4572fe7](https://github.com/mbret/prose-reader/commit/4572fe7091044cc9a75ee343a4b6dd987eb64605))

### Bug Fixes

* **react-reader:** name the quick menu buttons after what they do ([9489f33](https://github.com/mbret/prose-reader/commit/9489f339fb9ce79f25db63efa3ec0eeddd304846))
* **react-reader:** open each external link in a new tab ([4297f22](https://github.com/mbret/prose-reader/commit/4297f22abedcf86930a082b6386fc319f1c3679d)), references [mbret/oboku#847](https://github.com/mbret/oboku/issues/847)


## [49.1.0](https://github.com/mbret/prose-reader/compare/v49.0.0...v49.1.0) (2026-12-17)

### Features

* **enhancer-narration:** say how a playback ended by itself ([095e587](https://github.com/mbret/prose-reader/commit/095e5879c1c6efa523666f7608af91331327f16c))
* **react-reader:** show the controls of the narration in the quick menu ([7cbbd68](https://github.com/mbret/prose-reader/commit/7cbbd68ec6511459dca6ff65222735ac4a3d3c9e))

### Bug Fixes

* **enhancer-narration:** keep what a narration made heard through its pauses ([6e1b65b](https://github.com/mbret/prose-reader/commit/6e1b65b05dcf7f7fa7f48c18fb4a0914f506d638))


## [49.0.0](https://github.com/mbret/prose-reader/compare/v48.0.0...v49.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/react-reader





## [48.0.0](https://github.com/mbret/prose-reader/compare/v47.0.1...v48.0.0) (2026-12-16)

### ⚠ BREAKING CHANGES

* **core:** `reader.cfi.parseCfi` can return `undefined`.
  `reader.cfi.resolveCfi` no longer returns `itemIndex` and `isCfiRange`.
  `ConsolidatedResource.itemIndex` and `isCfiRange` are optional.
* **enhancer-annotations:** `RuntimeAnnotation` has `isCfiRange`.
* **core:** read a cfi only through parseCfi
* **enhancer-annotations:** RuntimeAnnotation.itemIndex and .isCfiRange are now
  annotation.parsedCfi?.itemIndex and annotation.parsedCfi?.isCfiRange.

### Features

* **react-reader:** disable the row of an annotation not found in this book, and give each row a menu to delete its annotation ([c016dcb](https://github.com/mbret/prose-reader/commit/c016dcbdd7607e719e61682778c3f20cebf2a73f))
* **react-reader:** list an annotation whose cfi cannot be read as not found, and open its drawer from its row ([52f1c87](https://github.com/mbret/prose-reader/commit/52f1c87e54fd95a297f915804cc43f7ba61b5313))

### Bug Fixes

* **core:** read a cfi that cannot be read as nothing ([05a6acd](https://github.com/mbret/prose-reader/commit/05a6acd11c26303153b90fffecb738c2e8c1cc42))
* **react-reader:** hide the floating time while the quick menu is open ([20a5155](https://github.com/mbret/prose-reader/commit/20a5155eb17e68bf6d524bed68615d3fcdd7ff4c))
* **react-reader:** make the quick menu compact on short landscape screens ([83a8073](https://github.com/mbret/prose-reader/commit/83a8073aa2f2e69601a93eb199208ac0f79d05de))
* **react-reader:** trim the quick menu bars on every screen ([1051769](https://github.com/mbret/prose-reader/commit/105176976818cdda9aaf9e4c66b641860ae1de76))

### Code Refactoring

* **core:** read a cfi only through parseCfi ([8aa3af6](https://github.com/mbret/prose-reader/commit/8aa3af67b69687af9e024568f40325178f4a302f))
* **enhancer-annotations:** a runtime annotation holds the read of its cfi ([0618d96](https://github.com/mbret/prose-reader/commit/0618d96c2be2a7864eeef7be68e6940609aeaf71))
* **enhancer-annotations:** carry whether the cfi of an annotation is a range ([42eadd9](https://github.com/mbret/prose-reader/commit/42eadd9441840998f9209f161a893266490f85fa))


## [47.0.1](https://github.com/mbret/prose-reader/compare/v47.0.0...v47.0.1) (2026-11-22)

### Bug Fixes

* **react-reader:** scrub the pages of the book when it has no chapters ([a9c54c6](https://github.com/mbret/prose-reader/commit/a9c54c6689351b8bf61d40a23aa22935cac09dd8))


## [47.0.0](https://github.com/mbret/prose-reader/compare/v46.1.0...v47.0.0) (2026-11-22)

### ⚠ BREAKING CHANGES

* **enhancer-annotations:** `reader.annotations.createAnnotation()` returns
  `{ cfi, highlightedText }` for a selection and `{ cfi }` for a page,
  without an `id`. react-reader's `onAnnotationCreate` reports a
  `NewAnnotation`, without an `id`. Give the annotation an `id` of your
  own, unique among the annotations you pass to the reader, before you
  store it.

### Features

* **enhancer-annotations:** let the app give a new annotation its id ([136cc17](https://github.com/mbret/prose-reader/commit/136cc17f4cffe815d7a4463949081e0b2f510f2c)), closes [#887](https://github.com/mbret/prose-reader/issues/887)
* **react-reader:** name the marker of a bookmarked page ([9c8046a](https://github.com/mbret/prose-reader/commit/9c8046a05e4f4f8d32f7910416c6ccd33bff6346))


## [46.1.0](https://github.com/mbret/prose-reader/compare/v46.0.0...v46.1.0) (2026-11-21)

### Features

* **react-reader:** show the text of a highlight in its row before it is located ([b7ca990](https://github.com/mbret/prose-reader/commit/b7ca990ba2b013ce5eaa3073a2964b983ad6a2ae))

### Bug Fixes

* **react-reader:** show the page of a highlight with no text in its dialog row ([bb37513](https://github.com/mbret/prose-reader/commit/bb37513033a58588fb0257e486925f1e7a670abe))
* **react-reader:** type the jsdom reader of the tests explicitly ([e977d2c](https://github.com/mbret/prose-reader/commit/e977d2c61dcddfbfa04adf5c3d72d37d75b71798))


## [46.0.0](https://github.com/mbret/prose-reader/compare/v45.0.0...v46.0.0) (2026-11-21)

### ⚠ BREAKING CHANGES

* **react-reader:** @prose-reader/react-reader declares reactjrx 7 as a peer dependency. Install it with `npm install reactjrx@7`. reactjrx 7 publishes ES modules only, and its types need TypeScript 5.0 or later.
* **enhancer-annotations:** `AnnotateParams` is renamed `AnnotateSelectionParams`,
  and its `selection` is required. `AnnotateAbsolutePageParams` no longer
  takes a `selection`. `createAnnotation` returns `undefined` for a
  selection that holds no range.
* **enhancer-annotations:** `createAnnotation` no longer takes `highlightColor`,
  `notes` or `selected`. It returns `{ id, cfi }`, typed
  `Pick<Annotation, "id" | "cfi">`. Add your other fields, such as
  `highlightColor` and `notes`, to the result. The result no longer holds
  `itemIndex` or any other property of the parameter. react-reader's
  `onAnnotationCreate` no longer receives `itemIndex`, `type`, `event` or
  `absolutePageIndex`.
* **enhancer-annotations:** `reader.annotations.highlightTap$` emits
  `{ event, annotation }` in place of `{ event, highlight }`. Read
  `annotation` where you read `highlight`.

  Part of [#835](https://github.com/mbret/prose-reader/issues/835), defects 1 and 2.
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

* compare annotations by content in the pages stream, and test a highlight before a bookmark ([6da6718](https://github.com/mbret/prose-reader/commit/6da67186c494671a31f7ab1c8a2c95b223ea67b9)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **core:** give a located resource a page only when the reader knows it ([cfded12](https://github.com/mbret/prose-reader/commit/cfded123853c3613416aa299ba3d0266f8da2b0a)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **enhancer-annotations:** annotate a selection or a page, and nothing without a range ([0ece142](https://github.com/mbret/prose-reader/commit/0ece142f4524ad9467bedb17a4f0b843459c3aec)), references [#835](https://github.com/mbret/prose-reader/issues/835)
* **enhancer-annotations:** keep the two forms of createAnnotation apart ([b77a123](https://github.com/mbret/prose-reader/commit/b77a123b5870891bff79e9030b3aad26f0905abf)), references [#835](https://github.com/mbret/prose-reader/issues/835)
* **enhancer-annotations:** return only the id and cfi from createAnnotation ([2a3febe](https://github.com/mbret/prose-reader/commit/2a3febe7187e5d08e5323b0d7f16551ad49e79f7)), references [#835](https://github.com/mbret/prose-reader/issues/835) [#718](https://github.com/mbret/prose-reader/issues/718)
* **react-reader:** keep the chapters of bookmarks unloaded for the page markers ([2f91257](https://github.com/mbret/prose-reader/commit/2f912579f8bb515dc00735c564c8338ce3b3af7d)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **react-reader:** locate in the Annotations dialog only the rows of the open tab ([598338b](https://github.com/mbret/prose-reader/commit/598338b7b7438e358450aaaac657e8f852e060da)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **react-reader:** make the rows of the dialogs buttons, so a click leaves the page's URL alone ([d6d547f](https://github.com/mbret/prose-reader/commit/d6d547fe94fbc08196fdecf2437c1eda012565bf))
* **react-reader:** navigate from a dialog row clicked before its annotation is located ([6cc2f95](https://github.com/mbret/prose-reader/commit/6cc2f954a0a22ab8465f72344b3d97e329113c9e))
* **react-reader:** require reactjrx 7 ([c657256](https://github.com/mbret/prose-reader/commit/c657256b878128235ad66d588ff1ea093e35c343)), closes [#832](https://github.com/mbret/prose-reader/issues/832)
* **react-reader:** tell a bookmark from a highlight by one rule ([f4d3f34](https://github.com/mbret/prose-reader/commit/f4d3f340498c4191defe5bc9c4f446fe97818f0b)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* ship ES modules only, and check every published package's types ([88122a6](https://github.com/mbret/prose-reader/commit/88122a6393a41e8b55b775c5507443a0c0ca72e7))

### Code Refactoring

* **enhancer-annotations:** report the taps on highlights from their layer, as `annotation` ([29e2a65](https://github.com/mbret/prose-reader/commit/29e2a659b463039cd5e09bc076a47c6f083edeed)), references [#835](https://github.com/mbret/prose-reader/issues/835)


## [45.0.0](https://github.com/mbret/prose-reader/compare/v44.0.0...v45.0.0) (2026-11-16)

**Note:** Version bump only for package @prose-reader/react-reader





## [44.0.0](https://github.com/mbret/prose-reader/compare/v43.0.0...v44.0.0) (2026-11-14)

### ⚠ BREAKING CHANGES

* **deps:** @prose-reader/react-reader needs reactjrx 6: its
  reactjrx peer is `6.x`. @prose-reader/react-native needs Expo SDK 58:
  its expo-file-system peer is `^58.0.0`.

### Build System

* **deps:** upgrade reactjrx to 6, Expo to SDK 58 and the other dependencies ([8b41a66](https://github.com/mbret/prose-reader/commit/8b41a66f69c7d78924eea0ff8bf199a009ad3a47))


## [43.0.0](https://github.com/mbret/prose-reader/compare/v42.0.0...v43.0.0) (2026-11-11)

**Note:** Version bump only for package @prose-reader/react-reader





## [42.0.0](https://github.com/mbret/prose-reader/compare/v41.0.0...v42.0.0) (2026-11-10)

### Features

* **react-reader:** accept reactjrx 5 as a peer ([8e910e7](https://github.com/mbret/prose-reader/commit/8e910e77d3d77c5691a8b9caae1fa7a73e132ff5))


## [41.0.0](https://github.com/mbret/prose-reader/compare/v40.0.0...v41.0.0) (2026-11-10)

**Note:** Version bump only for package @prose-reader/react-reader





## [40.0.0](https://github.com/mbret/prose-reader/compare/v39.0.0...v40.0.0) (2026-11-05)

### ⚠ BREAKING CHANGES

* **react-reader:** for a managed setting the app gives no value,
  react-reader writes defaultSettings, else the reader's default, over the
  value the reader was created with. Pass the values the reader should
  take as settings or defaultSettings. onSettingsChange reports a setting
  as undefined when the user sets it back to Default or Same as global:
  merging the changes leaves that scope without a value.
* **react-reader:** ReactReader no longer takes a reader. Render
  ReactReaderProvider with createReader, a memoized function that returns
  a new reader, and render ReactReader inside it. Move settings,
  settingsByScope, settingsScopes, onSettingsChange,
  onSettingsScopesChange, annotations, onAnnotationCreate,
  onAnnotationUpdate, onAnnotationDelete and zoomMaxScale to
  ReactReaderProvider. Stop mounting and destroying the reader in the
  app, stop giving the managed settings to createReader, remove the
  reader's container element from ReactReader's children, and get the
  reader from useReader().

### Features

* **react-reader:** add Default and Same as global, and defaultSettings ([d0477dd](https://github.com/mbret/prose-reader/commit/d0477dd433d3cbefacf72c6e63ae01e986891cec)), closes [#677](https://github.com/mbret/prose-reader/issues/677)
* **react-reader:** create the reader in ReactReaderProvider, and show it in ReactReader ([75fdb03](https://github.com/mbret/prose-reader/commit/75fdb03e507db5d3956264a1203c0b6d68efa7d2))
* **react-reader:** keep the reader while an Activity hides ReactReader ([17c2276](https://github.com/mbret/prose-reader/commit/17c227664f615a767b76399158dd09bbefd00bfe)), references [#684](https://github.com/mbret/prose-reader/issues/684)
* **react-reader:** offer Default or Same as global in the font size dialog ([87b5c5e](https://github.com/mbret/prose-reader/commit/87b5c5ecaa23cabdd01d9a0d8843e8f7a510ddd1))

### Bug Fixes

* **react-reader:** create the reader in a view rendered into a detached container ([93e222f](https://github.com/mbret/prose-reader/commit/93e222feea7b040ed2d30269f0d088ca04749465))
* **react-reader:** destroy the reader once React removes a ReactReader that an Activity hides ([9425639](https://github.com/mbret/prose-reader/commit/94256399a454e10f84ed4560a272e52bfc3004d1))
* **react-reader:** keep reporting reader changes after onSettingsChange throws ([f2f6f83](https://github.com/mbret/prose-reader/commit/f2f6f83b53c93692170db199cce99a6cbea10ed6))
* **react-reader:** keep the font size controls while the font size has no value ([be87579](https://github.com/mbret/prose-reader/commit/be87579b7a1253c4fa9733f9bf501ec7890572c2))
* **react-reader:** keep the view's menus and props in a context ReactReader owns ([af68159](https://github.com/mbret/prose-reader/commit/af681595d0697e79cb90fd1ac64a3022bb66ab1e))
* **react-reader:** let ReactReaderSettings hold the undefined it reports ([90b6ac4](https://github.com/mbret/prose-reader/commit/90b6ac4466d3bf38917270c3387ef0cf4d3b18df))
* **react-reader:** stop listening to a reader once it is replaced or unmounted ([86a43c0](https://github.com/mbret/prose-reader/commit/86a43c02eaa849577f5e87482986f08a53b65110))
* **react-reader:** stop listening to a reader once it is replaced or unmounted ([494fff6](https://github.com/mbret/prose-reader/commit/494fff6603d87cc182d3bd5f012998677b3eb5b2))
* **react-reader:** watch the root node of a hidden ReactReader's element ([1861601](https://github.com/mbret/prose-reader/commit/1861601eea0ea485165e4f594f6cd6dfe698ef84))


## [39.0.0](https://github.com/mbret/prose-reader/compare/v38.0.1...v39.0.0) (2026-11-04)

### ⚠ BREAKING CHANGES

* **react-reader:** react-reader needs reactjrx 4. An app on reactjrx 2
  or 3 upgrades it to 4.x. reactjrx 3 removed `useConcatMutation$`, and
  reactjrx 4 removed `Signal.setValue` and `Signal.subject`.

### Features

* **react-reader:** accept reactjrx 3 and 4, and move the apps to 4.0.4 ([744de54](https://github.com/mbret/prose-reader/commit/744de54f1e896ed7cd53ca1d5ec9c462c3e27dfc))
* **react-reader:** export useReader, typed by a Register declaration ([fe6a3b2](https://github.com/mbret/prose-reader/commit/fe6a3b298815955be66f1fee85feb67da30e4fd7))
* **react-reader:** require reactjrx 4 ([584330b](https://github.com/mbret/prose-reader/commit/584330b279276f5268400772058ca1119c974f00))

### Bug Fixes

* **react-reader:** hide the floating progress while react-reader's own quick menu is open ([13ed78c](https://github.com/mbret/prose-reader/commit/13ed78c3a0b5c8f3cb05e59123d8c6d10d9b3e25))
* **react-reader:** keep the quick menu uncontrolled when the app only listens to it ([a272851](https://github.com/mbret/prose-reader/commit/a272851cfcade94baf124af13bb9f52013a0a9bd))
* **react-reader:** throw when useReader runs outside ReactReader, and accept a declared reader that can be undefined ([4e37c68](https://github.com/mbret/prose-reader/commit/4e37c68185e95fc200c147f888ecebd1c980f3bb))
* **react-reader:** write every provider prop into the context, so a dropped prop goes back to undefined ([a1e0804](https://github.com/mbret/prose-reader/commit/a1e08040002afe338cd7f4df4a2896d076d22506))


## [38.0.1](https://github.com/mbret/prose-reader/compare/v38.0.0...v38.0.1) (2026-11-03)

**Note:** Version bump only for package @prose-reader/react-reader





## [38.0.0](https://github.com/mbret/prose-reader/compare/v37.0.0...v38.0.0) (2026-11-02)

### Features

* **react-reader:** add a theme menu ([f706b0a](https://github.com/mbret/prose-reader/commit/f706b0a1216c6877f9559832499bace4d12e2704))


## [37.0.0](https://github.com/mbret/prose-reader/compare/v36.0.0...v37.0.0) (2026-11-02)

### ⚠ BREAKING CHANGES

* **enhancer-gestures:** the gestures settings no longer have
  `fontScalePinchEnabled`, `fontScalePinchThrottleTime`,
  `fontScaleMinScale` and `fontScaleMaxScale`, and a pinch never changes
  `fontScale`. Remove those settings from the options and the
  `gestures.settings.update()` calls you pass. To resize text with a
  pinch, set `zoomMaxScale` to `1`, so that a pinch never zooms, and
  update `fontScale` from the pinch events of `reader.gestures.gestures$`.

### Features

* **react-reader:** manage the reader's theme like its other settings ([87bbd38](https://github.com/mbret/prose-reader/commit/87bbd38b6ab544ca90455c5f8aff09d9414612c8))
* **react-reader:** manage the theme with the other reader settings ([9e577ef](https://github.com/mbret/prose-reader/commit/9e577efd2f4f50e951b62d517668c85856674f1f))
* **react-reader:** write the theme into the reader without waiting ([1a607b1](https://github.com/mbret/prose-reader/commit/1a607b19ddc0985e854a8d333ea646144b4d8dd0))

### Bug Fixes

* **enhancer-gestures:** make a pinch only zoom ([c9d3f4b](https://github.com/mbret/prose-reader/commit/c9d3f4b6e9b7dc483ca48f632c0cf0f44189da7c)), closes [#654](https://github.com/mbret/prose-reader/issues/654)


## [36.0.0](https://github.com/mbret/prose-reader/compare/v35.0.1...v36.0.0) (2026-10-29)

### ⚠ BREAKING CHANGES

* **core:** give the spine a state, with its element and the first item awaiting layout

### Code Refactoring

* **core:** give the spine a state, with its element and the first item awaiting layout ([28efcd4](https://github.com/mbret/prose-reader/commit/28efcd41a9ed7dca52617cdb444b87667fea270a))


## [35.0.1](https://github.com/mbret/prose-reader/compare/v35.0.0...v35.0.1) (2026-10-28)

### Bug Fixes

* **react-reader:** do not report the values a reader starts with ([bc05daf](https://github.com/mbret/prose-reader/commit/bc05daff49eb49306fc25ad072caef8d2d2e97d8))


## [35.0.0](https://github.com/mbret/prose-reader/compare/v34.0.0...v35.0.0) (2026-10-28)

### ⚠ BREAKING CHANGES

* **react-reader:** the ReactReader props `fontSize`, `onFontSizeChange`,
  `fontSizeScope`, `onFontSizeScopeChange`, `fontSizeValues`, `spreadMode`,
  `onSpreadModeChange`, `spreadModeScope`, `onSpreadModeScopeChange` and
  `spreadModeValues` are replaced by `settings`, `onSettingsChange`,
  `settingsByScope`, `settingsScopes` and `onSettingsScopesChange`, keyed
  by `fontScale` and `spreadMode`. A change is reported as
  `onSettingsChange({ fontScale: 1.5 }, "book")` rather than
  `onFontSizeChange("book", 1.5)`. A setting whose scope has no value takes
  the global one.

### Features

* **react-reader:** export the types of the settings props ([7663968](https://github.com/mbret/prose-reader/commit/7663968adc74e481385c48e26522c5d67053526a))
* **react-reader:** take back in settingsScopes the scopes the app is given ([4579aa0](https://github.com/mbret/prose-reader/commit/4579aa0eab0a6a1203cacf50019e9c7de341d27e))
* **react-reader:** take the menu settings as one partial with one change callback ([6ef4598](https://github.com/mbret/prose-reader/commit/6ef459859603a45f11e4f8998cfb7deba8fe0be4))

### Bug Fixes

* **react-reader:** show in a scope's tab the value that scope applies ([98b29df](https://github.com/mbret/prose-reader/commit/98b29dffcdb68cd39329605e6257b31b37ebd1e4))
* **react-reader:** write a setting into the reader at once, the font scale once per drag ([1c0d2fa](https://github.com/mbret/prose-reader/commit/1c0d2fabf54d3adbe2e5b94ab2bc772e72b475f4))


## [34.0.0](https://github.com/mbret/prose-reader/compare/v33.0.0...v34.0.0) (2026-10-24)

**Note:** Version bump only for package @prose-reader/react-reader





## [33.0.0](https://github.com/mbret/prose-reader/compare/v32.0.0...v33.0.0) (2026-10-23)

**Note:** Version bump only for package @prose-reader/react-reader





## [32.0.0](https://github.com/mbret/prose-reader/compare/v31.0.0...v32.0.0) (2026-10-21)

### ⚠ BREAKING CHANGES

* **react-reader:** `@prose-reader/react-reader` takes `react` and
  `react-dom` 19.x as peer dependencies.
* `@prose-reader/react-reader` takes `reactjrx` 2.x as a
  peer dependency. Apps using it upgrade reactjrx to 2.x.

### Miscellaneous Chores

* move to reactjrx 2 ([c56bc9e](https://github.com/mbret/prose-reader/commit/c56bc9e2c405139f1a374cc25080317d98eddd13))
* **react-reader:** require React 19 ([20c3548](https://github.com/mbret/prose-reader/commit/20c3548ec93de85e177dae6ca8ca7720432c30bd))


## [31.0.0](https://github.com/mbret/prose-reader/compare/v30.3.0...v31.0.0) (2026-10-21)

**Note:** Version bump only for package @prose-reader/react-reader





## [30.2.0](https://github.com/mbret/prose-reader/compare/v30.1.2...v30.2.0) (2026-10-20)

**Note:** Version bump only for package @prose-reader/react-reader





## [30.1.2](https://github.com/mbret/prose-reader/compare/v30.1.1...v30.1.2) (2026-10-20)

**Note:** Version bump only for package @prose-reader/react-reader





## [30.1.1](https://github.com/mbret/prose-reader/compare/v30.1.0...v30.1.1) (2026-10-19)

**Note:** Version bump only for package @prose-reader/react-reader





## [30.0.0](https://github.com/mbret/prose-reader/compare/v29.0.0...v30.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/react-reader





## [29.0.0](https://github.com/mbret/prose-reader/compare/v28.2.0...v29.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/react-reader





## [28.2.0](https://github.com/mbret/prose-reader/compare/v28.1.0...v28.2.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/react-reader





## [28.1.0](https://github.com/mbret/prose-reader/compare/v28.0.0...v28.1.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/react-reader





## [28.0.0](https://github.com/mbret/prose-reader/compare/v27.0.0...v28.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/react-reader





## [27.0.0](https://github.com/mbret/prose-reader/compare/v26.0.0...v27.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/react-reader





## [26.0.0](https://github.com/mbret/prose-reader/compare/v25.1.0...v26.0.0) (2026-10-19)

**Note:** Version bump only for package @prose-reader/react-reader





## [25.1.0](https://github.com/mbret/prose-reader/compare/v25.0.1...v25.1.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/react-reader





## [25.0.1](https://github.com/mbret/prose-reader/compare/v25.0.0...v25.0.1) (2026-10-10)

### Bug Fixes

* declare the MIT license in every published package ([fefd424](https://github.com/mbret/prose-reader/commit/fefd424c2bf8aba9e925ffb1022fa9ef3a08b15d))


## [25.0.0](https://github.com/mbret/prose-reader/compare/v24.0.0...v25.0.0) (2026-10-10)

**Note:** Version bump only for package @prose-reader/react-reader





## [24.0.0](https://github.com/mbret/prose-reader/compare/v23.0.0...v24.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/react-reader





## [23.0.0](https://github.com/mbret/prose-reader/compare/v22.0.2...v23.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/react-reader





## [22.0.2](https://github.com/mbret/prose-reader/compare/v22.0.1...v22.0.2) (2026-09-27)

**Note:** Version bump only for package @prose-reader/react-reader





## [22.0.1](https://github.com/mbret/prose-reader/compare/v22.0.0...v22.0.1) (2026-09-27)

**Note:** Version bump only for package @prose-reader/react-reader





## [22.0.0](https://github.com/mbret/prose-reader/compare/v21.0.2...v22.0.0) (2026-09-27)

**Note:** Version bump only for package @prose-reader/react-reader





## [21.0.2](https://github.com/mbret/prose-reader/compare/v21.0.1...v21.0.2) (2026-09-27)

**Note:** Version bump only for package @prose-reader/react-reader





## [21.0.1](https://github.com/mbret/prose-reader/compare/v21.0.0...v21.0.1) (2026-09-27)

**Note:** Version bump only for package @prose-reader/react-reader





## [21.0.0](https://github.com/mbret/prose-reader/compare/v20.0.1...v21.0.0) (2026-09-27)

### Features

* **react-reader:** manage the spread mode through props, as the font size ([80f3b02](https://github.com/mbret/prose-reader/commit/80f3b027133dfbb7999d323dc0a44f638f1c08dd))

### Bug Fixes

* **react-reader:** keep the app's setting value over the one the reader holds when met ([d747b4e](https://github.com/mbret/prose-reader/commit/d747b4e56c7bcb19e9ba68c4fa6dc84bf54d24ff))


## [20.0.1](https://github.com/mbret/prose-reader/compare/v20.0.0...v20.0.1) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [20.0.0](https://github.com/mbret/prose-reader/compare/v19.0.0...v20.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [19.0.0](https://github.com/mbret/prose-reader/compare/v18.0.0...v19.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [18.0.0](https://github.com/mbret/prose-reader/compare/v17.0.4...v18.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [17.0.4](https://github.com/mbret/prose-reader/compare/v17.0.3...v17.0.4) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [17.0.3](https://github.com/mbret/prose-reader/compare/v17.0.2...v17.0.3) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [17.0.2](https://github.com/mbret/prose-reader/compare/v17.0.1...v17.0.2) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [17.0.1](https://github.com/mbret/prose-reader/compare/v17.0.0...v17.0.1) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [17.0.0](https://github.com/mbret/prose-reader/compare/v16.0.1...v17.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [16.0.1](https://github.com/mbret/prose-reader/compare/v16.0.0...v16.0.1) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [16.0.0](https://github.com/mbret/prose-reader/compare/v15.0.1...v16.0.0) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [15.0.1](https://github.com/mbret/prose-reader/compare/v15.0.0...v15.0.1) (2026-09-26)

**Note:** Version bump only for package @prose-reader/react-reader





## [15.0.0](https://github.com/mbret/prose-reader/compare/v14.1.0...v15.0.0) (2026-09-26)


### ⚠ BREAKING CHANGES

* **core:** `shouldUseSpreadModeForViewport` is removed from
`@prose-reader/core`. Call `reader.viewport.wouldSpreadAt(size)` instead,
which reads the book and the `spreadMode` setting from the reader.
`Context.update` accepts only `rootElement` and `hasVerticalWriting`.

### Features

* **core:** ask the reader about spreads instead of free functions ([33d9b41](https://github.com/mbret/prose-reader/commit/33d9b41e4f28beb762d53da58fdeb296a97872f9))
* **react-reader:** add a layout dialog to the quick menu ([8a3ce75](https://github.com/mbret/prose-reader/commit/8a3ce7517846534fd8832713ca4e350ebd7d2664)), closes [#424](https://github.com/mbret/prose-reader/issues/424)


### Bug Fixes

* **deps:** declare the rxjs versions each package needs ([1b31ae0](https://github.com/mbret/prose-reader/commit/1b31ae0031a7d1eb6b2d914dbbc70ebd8c88b9d1))
* **deps:** raise the rxjs floor to 7.5.5, the first to export its types ([eecd5af](https://github.com/mbret/prose-reader/commit/eecd5af26db5fb1c999b7f1012c11ae286206288))



## [14.0.0](https://github.com/mbret/prose-reader/compare/v13.0.5...v14.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/react-reader





## [13.0.5](https://github.com/mbret/prose-reader/compare/v13.0.4...v13.0.5) (2026-09-25)

**Note:** Version bump only for package @prose-reader/react-reader





## [13.0.4](https://github.com/mbret/prose-reader/compare/v13.0.3...v13.0.4) (2026-09-25)

**Note:** Version bump only for package @prose-reader/react-reader





## [13.0.3](https://github.com/mbret/prose-reader/compare/v13.0.2...v13.0.3) (2026-09-25)

**Note:** Version bump only for package @prose-reader/react-reader





## [13.0.2](https://github.com/mbret/prose-reader/compare/v13.0.1...v13.0.2) (2026-09-25)

**Note:** Version bump only for package @prose-reader/react-reader





## [13.0.1](https://github.com/mbret/prose-reader/compare/v13.0.0...v13.0.1) (2026-09-25)

**Note:** Version bump only for package @prose-reader/react-reader





## [13.0.0](https://github.com/mbret/prose-reader/compare/v12.0.0...v13.0.0) (2026-09-25)

**Note:** Version bump only for package @prose-reader/react-reader





## [12.0.0](https://github.com/mbret/prose-reader/compare/v11.0.0...v12.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/react-reader





## [11.0.0](https://github.com/mbret/prose-reader/compare/v10.0.0...v11.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/react-reader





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

**Note:** Version bump only for package @prose-reader/react-reader





## [8.0.1](https://github.com/mbret/prose-reader/compare/v8.0.0...v8.0.1) (2026-09-24)

**Note:** Version bump only for package @prose-reader/react-reader





## [8.0.0](https://github.com/mbret/prose-reader/compare/v7.0.4...v8.0.0) (2026-09-24)

**Note:** Version bump only for package @prose-reader/react-reader





## [7.0.4](https://github.com/mbret/prose-reader/compare/v7.0.3...v7.0.4) (2026-09-24)

**Note:** Version bump only for package @prose-reader/react-reader





## [7.0.3](https://github.com/mbret/prose-reader/compare/v7.0.2...v7.0.3) (2026-09-24)

**Note:** Version bump only for package @prose-reader/react-reader





## [7.0.2](https://github.com/mbret/prose-reader/compare/v7.0.1...v7.0.2) (2026-09-24)

**Note:** Version bump only for package @prose-reader/react-reader





## [7.0.1](https://github.com/mbret/prose-reader/compare/v7.0.0...v7.0.1) (2026-09-23)

**Note:** Version bump only for package @prose-reader/react-reader





## [7.0.0](https://github.com/mbret/prose-reader/compare/v6.0.0...v7.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/react-reader





## [6.0.0](https://github.com/mbret/prose-reader/compare/v5.0.0...v6.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/react-reader





## [5.0.0](https://github.com/mbret/prose-reader/compare/v4.0.2...v5.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/react-reader





## [4.0.1](https://github.com/mbret/prose-reader/compare/v4.0.0...v4.0.1) (2026-09-23)

**Note:** Version bump only for package @prose-reader/react-reader





## [4.0.0](https://github.com/mbret/prose-reader/compare/v3.0.0...v4.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/react-reader





## [3.0.0](https://github.com/mbret/prose-reader/compare/v2.0.3...v3.0.0) (2026-09-23)

**Note:** Version bump only for package @prose-reader/react-reader





## [2.0.3](https://github.com/mbret/prose-reader/compare/v2.0.2...v2.0.3) (2026-09-22)

**Note:** Version bump only for package @prose-reader/react-reader





## [2.0.2](https://github.com/mbret/prose-reader/compare/v2.0.1...v2.0.2) (2026-09-22)


### Bug Fixes

* **release:** give lerna the edges its graph is missing ([#372](https://github.com/mbret/prose-reader/issues/372)) ([d8323ff](https://github.com/mbret/prose-reader/commit/d8323ffebbdd710c88bb2950b7a9358da3a34d64))



## [2.0.1](https://github.com/mbret/prose-reader/compare/v2.0.0...v2.0.1) (2026-09-22)


### Bug Fixes

* **build:** annotate the exported types declaration emit cannot infer, and reattach the apps to the workspace ([#371](https://github.com/mbret/prose-reader/issues/371)) ([6091f84](https://github.com/mbret/prose-reader/commit/6091f84d77e267cd07afef0d37257f24c20f0758))



## [2.0.0](https://github.com/mbret/prose-reader/compare/v1.374.2...v2.0.0) (2026-09-22)

**Note:** Version bump only for package @prose-reader/react-reader





## [1.374.1](https://github.com/mbret/prose-reader/compare/v1.374.0...v1.374.1) (2026-09-21)

**Note:** Version bump only for package @prose-reader/react-reader
