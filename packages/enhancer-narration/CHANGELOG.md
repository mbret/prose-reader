# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

* **core:** mount() throws on a reader that an enhancer built
  with a spread. An enhancer outside the repository must return
  extendReader(reader, extension).

### Features

* **core:** build each enhancer's reader with extendReader() ([c95fb21](https://github.com/mbret/prose-reader/commit/c95fb21dfe9dd498ac1323749488d7eaeae58d27))


## [52.0.0](https://github.com/mbret/prose-reader/compare/v51.0.0...v52.0.0) (2026-12-21)

**Note:** Version bump only for package @prose-reader/enhancer-narration





## [51.0.0](https://github.com/mbret/prose-reader/compare/v50.1.0...v51.0.0) (2026-12-18)

**Note:** Version bump only for package @prose-reader/enhancer-narration





## [50.0.0](https://github.com/mbret/prose-reader/compare/v49.4.0...v50.0.0) (2026-12-18)

### ⚠ BREAKING CHANGES

* **enhancer-narration:** the narration no longer asks a source about a spine item whose renderer says `mayContainText: false`, such as an image or an audio track. Before, only the speech source skipped such an item. A source of your own that narrates one needs a renderer that says `mayContainText: true` for it.

### Features

* **enhancer-narration:** say when a book has nothing to narrate ([a5979b6](https://github.com/mbret/prose-reader/commit/a5979b64f56ad294542735de7ac208cad533e572))


## [49.4.0](https://github.com/mbret/prose-reader/compare/v49.3.0...v49.4.0) (2026-12-18)

### Bug Fixes

* **enhancer-narration:** do not count a sentence that ends a page as on the next page ([d5f32d9](https://github.com/mbret/prose-reader/commit/d5f32d9035bb4202720f72490f24c0803d2648b6))


## [49.3.0](https://github.com/mbret/prose-reader/compare/v49.2.0...v49.3.0) (2026-12-17)

### Features

* **enhancer-narration:** pick a voice of higher quality in browserVoices() ([63eefdf](https://github.com/mbret/prose-reader/commit/63eefdf2b91fa76c94868fcdfae536257e1602e7))

### Bug Fixes

* **enhancer-narration:** prefer the region of the script that a text names ([9a8bac0](https://github.com/mbret/prose-reader/commit/9a8bac083f5136f15de5b7df299282df10e9d8bd))


## [49.2.0](https://github.com/mbret/prose-reader/compare/v49.1.0...v49.2.0) (2026-12-17)

### Features

* **enhancer-narration:** the reader follows the narration ([3416d43](https://github.com/mbret/prose-reader/commit/3416d434c0a09a774f03968b8db7892e2590ec32))

### Bug Fixes

* **enhancer-narration:** do not load a spine item that has no text ([c366f5e](https://github.com/mbret/prose-reader/commit/c366f5ec94a76e4d48357ac03834381ae867696f))
* **enhancer-narration:** follow the active unit from one read of its cfi ([74c46c0](https://github.com/mbret/prose-reader/commit/74c46c0caca0637779174bd23507fcceb5dd7ecb))
* **enhancer-narration:** give the state and the place of the playback in one delivery ([7d2019b](https://github.com/mbret/prose-reader/commit/7d2019bdf07309d15b96bc201d6f52179163af84))
* **enhancer-narration:** hear a request to go elsewhere while the playback has no unit ([0e5aede](https://github.com/mbret/prose-reader/commit/0e5aede27764effaa0436151c2d1a494cc14f59d))
* **enhancer-narration:** read where the active unit is when the pagination settles ([b11bdf7](https://github.com/mbret/prose-reader/commit/b11bdf72f870ddb1bdbf4c9c190e975e03c15a5c))


## [49.1.0](https://github.com/mbret/prose-reader/compare/v49.0.0...v49.1.0) (2026-12-17)

### Features

* **enhancer-narration:** paint the active unit on the page ([95dc39d](https://github.com/mbret/prose-reader/commit/95dc39ddaa55e42fb9bb9e5bb374e4af5b9b6301))
* **enhancer-narration:** paint the active unit with @prose-reader/highlight, in a color the app sets ([20e6642](https://github.com/mbret/prose-reader/commit/20e6642e2036d7c053345b0f3c71c64c637bc0cc))
* **enhancer-narration:** say how a playback ended by itself ([095e587](https://github.com/mbret/prose-reader/commit/095e5879c1c6efa523666f7608af91331327f16c))
* **enhancer-narration:** tell the sources of a playback in the call of play() ([16b48c2](https://github.com/mbret/prose-reader/commit/16b48c2d7b2a65819c89745d8ba710830c684fe9))

### Bug Fixes

* **enhancer-narration:** keep painting after a unit whose cfi cannot be read, and let the text keep its color ([5053bff](https://github.com/mbret/prose-reader/commit/5053bff9e525573f4bff564839d3ccb9b3cc3319))
* **enhancer-narration:** keep what a narration made heard through its pauses ([6e1b65b](https://github.com/mbret/prose-reader/commit/6e1b65b05dcf7f7fa7f48c18fb4a0914f506d638))
* **enhancer-narration:** paint the active unit from the read of its cfi ([21de29f](https://github.com/mbret/prose-reader/commit/21de29f8482ea9e3d221d9050c1dba0b2c9f89d3))
* **enhancer-narration:** tell the sources once the previous sound is stopped ([abfd628](https://github.com/mbret/prose-reader/commit/abfd628cae178db837ba96ce3a9577693f7f6220))


## [49.0.0](https://github.com/mbret/prose-reader/compare/v48.0.0...v49.0.0) (2026-12-16)

**Note:** Version bump only for package @prose-reader/enhancer-narration





## [48.0.0](https://github.com/mbret/prose-reader/compare/v47.0.1...v48.0.0) (2026-12-16)

### Features

* **enhancer-narration:** add the engine of the browser's voices ([9d8bfe0](https://github.com/mbret/prose-reader/commit/9d8bfe006779050e3735dd8bfd38175042ee9010))
* **enhancer-narration:** add the narration enhancer and its source contract ([02ad135](https://github.com/mbret/prose-reader/commit/02ad1354e22edab6f93f88005795516063f20c39)), references [#902](https://github.com/mbret/prose-reader/issues/902)
* **enhancer-narration:** add the speech source ([ce4612a](https://github.com/mbret/prose-reader/commit/ce4612ab5893eca5473cfa955961fc3adda855d0))
* **enhancer-narration:** cut a document into the sentences a voice can speak ([101c3df](https://github.com/mbret/prose-reader/commit/101c3df0927cbd35e1052883c7041f5a72496ff1))
* **enhancer-narration:** start on the visible page, and play from a cfi ([a410260](https://github.com/mbret/prose-reader/commit/a410260b84a41b15ad86d6f6f4b397c4cd5417bc)), references [#902](https://github.com/mbret/prose-reader/issues/902)

### Bug Fixes

* **enhancer-narration:** find the spine item of a played cfi from its read ([1383d14](https://github.com/mbret/prose-reader/commit/1383d147b39a9e4dbb56d9336b1432e1792825f9))
* **enhancer-narration:** give each sentence its own language, and keep the words around what is left out apart ([df0d514](https://github.com/mbret/prose-reader/commit/df0d514eda97579e1070b7840cb494a2c99f6f0f))
* **enhancer-narration:** give the voices of a speech synthesis that has no events ([6bad8a9](https://github.com/mbret/prose-reader/commit/6bad8a9d2433c55a80274b698b402c80e0970856))
* **enhancer-narration:** go on when a source throws as its sound is stopped ([72c3905](https://github.com/mbret/prose-reader/commit/72c3905e5b5bd216555abda562d3d46560f97e22)), references [#902](https://github.com/mbret/prose-reader/issues/902)
* **enhancer-narration:** hold through long books, failed sources and commands sent by subscribers ([103af0c](https://github.com/mbret/prose-reader/commit/103af0c8a457f49031604dfd6c132c6ce840e454)), references [#902](https://github.com/mbret/prose-reader/issues/902)
* **enhancer-narration:** ignore a cfi that cannot be read, and keep the active unit known ([8f1a6db](https://github.com/mbret/prose-reader/commit/8f1a6db47348a158f782ae33759d9a570dacdda4))
* **enhancer-narration:** read an empty lang as an unknown language ([bbe718e](https://github.com/mbret/prose-reader/commit/bbe718e80b85e626827b27f2e63fa98b8222e328))
* **enhancer-narration:** read every block and hidden element of the HTML standard ([3102aef](https://github.com/mbret/prose-reader/commit/3102aef467e703de25e0261d888d2728a0e9ad7d))
* **enhancer-narration:** report what a source throws in a teardown that runs as it is subscribed to ([c78e54f](https://github.com/mbret/prose-reader/commit/c78e54fbde2144e0eb7540dfeab3a1d8fc2bcc66))
* **enhancer-narration:** speak the text of a CDATA section ([6a8aa8d](https://github.com/mbret/prose-reader/commit/6a8aa8d36fec90ca80e570c957c0403700a1078a))
* **enhancer-narration:** start with the unit a place is in, and pause when it cannot be found ([f400518](https://github.com/mbret/prose-reader/commit/f4005187c6ea9ed6b3d952ef8d48d1fc0448b781))
* **enhancer-narration:** wait for a settled pagination before a first start ([0322646](https://github.com/mbret/prose-reader/commit/0322646b48f7f9b8d32fde8c1a45941da272566c)), references [#902](https://github.com/mbret/prose-reader/issues/902)

### Performance Improvements

* **enhancer-narration:** find the start unit by binary search ([0c7138c](https://github.com/mbret/prose-reader/commit/0c7138c6fc915b8f9c09a761cfba37ee66fa3e1a))
