# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

* **archive-reader:** `createArchiveFromText` no longer gives its archive a
  package document or the filename `content.txt`. Its mime type defaults to
  `text/plain` whatever options are given.
* **mobi-to-epub:** `MobiEpub.paths` is replaced by `MobiEpub.files`. Read
  the paths with `book.files.map(({ path }) => path)`.
* **enhancer-pdf:** a PDF archive holds only its page records. Its
  manifest takes the filename as title, has renditionSpread auto and no
  renditionFlow, and lists no navigation document in its items.
* **archive-reader:** a url archive holds no package document. Its manifest
  has renditionSpread auto, no renditionFlow when it is pre-paginated,
  and items without a media type.
* **core:** mount() throws on a reader that an enhancer built
  with a spread. An enhancer outside the repository must return
  extendReader(reader, extension).
* **core:** on a screen that reports safe area insets, the text of
  reflowable pages moves away from the edges. A browser reports them only
  to a page with `viewport-fit=cover`. Set `safeAreaInsets: false` to keep
  the old margins.

### Features

* **archive-reader:** a list of urls gives its structure instead of a package document ([56384f7](https://github.com/mbret/prose-reader/commit/56384f7c1dadaeb33426f65fd00c99f1f537cb71))
* **archive-reader:** let the creator of an archive give the structure of the book ([ed8861c](https://github.com/mbret/prose-reader/commit/ed8861cb2258bdbb95be838f7865773b7ad54bdf))
* **archive-reader:** open Kindle .mobi books ([ff70792](https://github.com/mbret/prose-reader/commit/ff7079214b0e9413fb328890a43e7fdfadfb41cf))
* **archive-reader:** weigh the chapters of a MOBI book by their size ([82f8303](https://github.com/mbret/prose-reader/commit/82f83031ffea978501f4e44fbb5e384bfced4bc9))
* **core:** build each enhancer's reader with extendReader() ([c95fb21](https://github.com/mbret/prose-reader/commit/c95fb21dfe9dd498ac1323749488d7eaeae58d27))
* **core:** follow the notch when the screen turns from one landscape to the other ([63b90b3](https://github.com/mbret/prose-reader/commit/63b90b38eb01916132208edabc3819fed2237d3f))
* **core:** grow the page margins by the safe area insets the app gives ([c2f53dc](https://github.com/mbret/prose-reader/commit/c2f53dcff40c18031cc303825d32a9ca02bbbd38))
* **core:** read the safe area insets of the screen by default ([185ee9c](https://github.com/mbret/prose-reader/commit/185ee9cc5e96a68a7ef8585752c5094908b30312))
* **enhancer-pdf:** a PDF archive gives its structure instead of a package document ([e7bd6d3](https://github.com/mbret/prose-reader/commit/e7bd6d3469207956d1d233122cb892184a3c6e7f))
* **front:** open .mobi books in the demo ([8a51f44](https://github.com/mbret/prose-reader/commit/8a51f440f94e1d889d51bd06ce913fc5fad2ee3a))
* **front:** open AZW3, AZW and PRC Kindle books in the demo ([24ba047](https://github.com/mbret/prose-reader/commit/24ba047cf08894ce877118cb7d516783ccd90dcb))
* **front:** put a Kindle MOBI book on the demo shelf ([6020c3b](https://github.com/mbret/prose-reader/commit/6020c3bcd7b1919bbc7e459b24a6fa83556aa6a2)), references [#11](https://github.com/mbret/prose-reader/issues/11)
* **mobi-to-epub:** convert a MOBI 7 book to the files of an EPUB ([e2cb62d](https://github.com/mbret/prose-reader/commit/e2cb62dfd58e0b45f82465323277de0b90749890))
* **mobi-to-epub:** convert the documents of KF8 (AZW3) books ([d1f1254](https://github.com/mbret/prose-reader/commit/d1f1254fa7030d27d9410748f42a89bcbbac98de))
* **mobi-to-epub:** convert the images and fonts of KF8 books ([ddf44bf](https://github.com/mbret/prose-reader/commit/ddf44bf9bb0f08ae1760ebb188c0b3c7d1bf34ab))
* **mobi-to-epub:** declare Calibre fixed-layout KF8 books pre-paginated ([dc41cc5](https://github.com/mbret/prose-reader/commit/dc41cc50294d7909911e9e6ce033f5e6a6aa5a95))
* **mobi-to-epub:** declare fixed-layout KF8 books pre-paginated ([d8c1395](https://github.com/mbret/prose-reader/commit/d8c1395620b399ff25041a0f07ad7333fecfb52f))
* **mobi-to-epub:** estimate the size of each chapter ([bb1f339](https://github.com/mbret/prose-reader/commit/bb1f339f9e19ca3c3ff0b8b2d38e92b08f5952f0))
* **mobi-to-epub:** put the SVG images of KF8 books inside their documents ([f53ba0c](https://github.com/mbret/prose-reader/commit/f53ba0c383493a4cf899f48a37d6cd994d7c9f4a))
* **mobi-to-epub:** read the records, headers and indexes of a .mobi file ([9bbfffc](https://github.com/mbret/prose-reader/commit/9bbfffc201cd6a04186caf05e41bcd28e3b66092))

### Bug Fixes

* **archive-reader:** keep what the records say when the structure leaves it out ([ac48a7c](https://github.com/mbret/prose-reader/commit/ac48a7c5f1b150b456abbd47c8925e1b58221555))
* **mobi-to-epub:** read links, images and the guide in any case ([0268703](https://github.com/mbret/prose-reader/commit/0268703232b81b0cc873a5148618b1b4958710e4))
* **mobi-to-epub:** read only ASCII whitespace as whitespace in Kindle markup ([f94d396](https://github.com/mbret/prose-reader/commit/f94d396aed6ea5cd4efb4145e8c6d9677d9ac0f9))
* **mobi-to-epub:** reject a file that is not a MOBI book as not-mobi ([87a1943](https://github.com/mbret/prose-reader/commit/87a1943e1b10f287cd2d83cff4c3bab5cce37c0e))
* **streamer:** keep a remote resource's url as given in the manifest ([01ed228](https://github.com/mbret/prose-reader/commit/01ed228de6df8f17cadce61d895c643c0f8a449c))


## [52.0.0](https://github.com/mbret/prose-reader/compare/v51.0.0...v52.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

* **shared:** `@prose-reader/shared` no longer exports `urlJoin` and
  `getParentPath`.
* **enhancer-pdf:** `createArchiveFromPdf` takes the loading task that `getDocument` from `pdfjs-dist` returns, in place of a `Blob`. Call `createArchiveFromPdf(getDocument({ data: new Uint8Array(await blob.arrayBuffer()), wasmUrl }), filename)`. Serve the files of `pdfjs-dist/wasm` from one folder and pass its URL as `wasmUrl`, or scanned PDFs show no page image.
* **streamer:** a manifest generated without a base url names its
  resources under https://book.invalid/ instead of file://, and
  Streamer.fetchResource strips https://book.invalid/ instead of file://. The
  items of an archive without a package document get the base url, or
  https://book.invalid/, as their spine items do. createManifestResourceHref
  no longer escapes the base url, and an absolute http(s) resource path keeps
  its url when a base url is given too.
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
* **enhancer-pdf:** the archive of `createArchiveFromPdf` no longer carries
  `proxyDocument`. The app starts the pdf.js loading task, so it reads the
  document from `loadingTask.promise`.

### Features

* **core:** give each side of a page its own margin ([32092b3](https://github.com/mbret/prose-reader/commit/32092b38bfbada643a8e1ba8804b336157a26c3c))
* **enhancer-pdf:** turn the PDF outline into the table of contents ([384908d](https://github.com/mbret/prose-reader/commit/384908d037a681ad03944927a86f8335e7e7d45f))

### Bug Fixes

* **core:** resolve the href of a manifest item as a url, with no file:// strip ([fe64219](https://github.com/mbret/prose-reader/commit/fe6421945a015e08f9b34938ae06464bcbf30093)), references [#1021](https://github.com/mbret/prose-reader/issues/1021)
* **enhancer-pdf:** find the page of a record by its uri, not its position ([b3b6573](https://github.com/mbret/prose-reader/commit/b3b65735a663c6d4683f4727f1ca19dd9e907a31))
* **enhancer-pdf:** give no table of contents entry an empty label ([69e5794](https://github.com/mbret/prose-reader/commit/69e579436cba02801a38322accd950dcadbcf00e))
* **enhancer-pdf:** open the pdf.js loading task that the app starts ([dd077e4](https://github.com/mbret/prose-reader/commit/dd077e476db632382ecbbc4f850aca49d64d9a30))
* **streamer:** give every manifest href one shape, under https://book.invalid/ without a base url ([df669dc](https://github.com/mbret/prose-reader/commit/df669dc9d6b7ad57151a5d98e871c25cffd6f35d))

### Code Refactoring

* **shared:** remove urlJoin and getParentPath ([aa046a7](https://github.com/mbret/prose-reader/commit/aa046a725bbcfe7c60af65c7102c87451f865b31))


## [51.0.0](https://github.com/mbret/prose-reader/compare/v50.1.0...v51.0.0) (2026-12-18)

### ⚠ BREAKING CHANGES

* **archive-reader:** remove the orderByAlpha option of the creators

### Features

* **archive-reader:** read the pages of a book without an OPF in name order ([d8ab042](https://github.com/mbret/prose-reader/commit/d8ab0426295e509471267a3cad410a152af3a8ee))
* **core:** accept a Promise from getResource ([db1efe2](https://github.com/mbret/prose-reader/commit/db1efe2b590e7a0056388fc3a14d1bc0b72144e4))
* **front:** open a demo book without the service worker ([3af1da1](https://github.com/mbret/prose-reader/commit/3af1da1537ffd95047592dd702d015de4208f2f7))
* **react-reader:** fit the bottom bar of the quick menu on a phone ([927cba6](https://github.com/mbret/prose-reader/commit/927cba6c51eaa9e37f6db834c6737aa5818c9d57))
* **react-reader:** label the progress in the book as such ([ef1f110](https://github.com/mbret/prose-reader/commit/ef1f110e74a4222fe846986a7d9fe53cfb10baaf))

### Bug Fixes

* **core:** keep a chapter off the blank page of an odd-width spread ([e4b4418](https://github.com/mbret/prose-reader/commit/e4b441808bd987ff7b3b935438301f1307e5d705))
* **react-reader:** report the bottom bar's size in the next frame ([e1817c4](https://github.com/mbret/prose-reader/commit/e1817c478bde5f059d0c0d05618455e401fa5bdf))

### Code Refactoring

* **archive-reader:** remove the orderByAlpha option of the creators ([f211b24](https://github.com/mbret/prose-reader/commit/f211b242b67958abd7640ba1ef0a2ea5c685163e))


## [50.1.0](https://github.com/mbret/prose-reader/compare/v50.0.0...v50.1.0) (2026-12-18)

### Features

* **archive-reader:** keep a collection position as the source writes it ([5299853](https://github.com/mbret/prose-reader/commit/52998537d3bfcc2d8c1a1af251760aa6d014ece2))
* **metadata-fetcher:** fetch the full Google Books record of the best match ([e026d17](https://github.com/mbret/prose-reader/commit/e026d17a24d587ddffaa9a43415d4f264f138bd7))


## [50.0.0](https://github.com/mbret/prose-reader/compare/v49.4.0...v50.0.0) (2026-12-18)

### ⚠ BREAKING CHANGES

* **enhancer-narration:** the narration no longer asks a source about a spine item whose renderer says `mayContainText: false`, such as an image or an audio track. Before, only the speech source skipped such an item. A source of your own that narrates one needs a renderer that says `mayContainText: true` for it.

### Features

* **enhancer-narration:** say when a book has nothing to narrate ([a5979b6](https://github.com/mbret/prose-reader/commit/a5979b64f56ad294542735de7ac208cad533e572))
* **front:** let the book shelf share the shaded band of the showcase ([dfc5c5a](https://github.com/mbret/prose-reader/commit/dfc5c5aa2e3e0364a44a0105c2c3d5ec6a5df01f))
* **front:** put the book shelf and the test bench on one /demo page ([b16fa68](https://github.com/mbret/prose-reader/commit/b16fa682c35113bce9efc0abf6cac77d856ca60e))
* **front:** show read aloud in the feature grid of the home page ([d894647](https://github.com/mbret/prose-reader/commit/d8946476d2ba71a6c1b8d5bbca1983eb043e9328))
* **front:** show the sample books on a book shelf of the landing page ([d39ee5e](https://github.com/mbret/prose-reader/commit/d39ee5e7eb887378a2d7bb30c94629e6663e84d5))
* **react-reader:** disable the Read aloud button on a book with nothing to narrate ([f9f93bc](https://github.com/mbret/prose-reader/commit/f9f93bcedb16d9e4900b0c2337724700d40e6cf4))

### Bug Fixes

* **front:** link the reader's error screen straight to the demo page ([a9f3d36](https://github.com/mbret/prose-reader/commit/a9f3d365290dd197eaf7a36213099b134f9d0d09))
* **react-reader:** keep the menus clear of the notch and the system bars ([42200cf](https://github.com/mbret/prose-reader/commit/42200cffbda5569453d1af703a318d1eafe52b45))

### Performance Improvements

* **core:** look up toc candidates by href on demand, like the fallback ([05444d0](https://github.com/mbret/prose-reader/commit/05444d08ea29c1e61da561a7973c86545cf0d36b))
* **core:** resolve offscreen chapter fallbacks on demand ([c79b44c](https://github.com/mbret/prose-reader/commit/c79b44ca18a9b0f5f7eaf8e70d85a559e6d67014))


## [49.4.0](https://github.com/mbret/prose-reader/compare/v49.3.0...v49.4.0) (2026-12-18)

### Features

* **core:** give the pages that a range starts and ends on ([fc9e7c9](https://github.com/mbret/prose-reader/commit/fc9e7c9a6cccf463d58a1ffc77b6693b4af80324))
* **front:** mark the website's sections with a change of color, not a line ([a559c13](https://github.com/mbret/prose-reader/commit/a559c139f084f185ec3db8111531dbdadf7aadae))
* **front:** open the phone menu of the header as a drawer ([d39dc3f](https://github.com/mbret/prose-reader/commit/d39dc3f3431496742621cdeae3a558fa5eedc36d))
* **front:** show the header links on phones in a menu ([8fd5be1](https://github.com/mbret/prose-reader/commit/8fd5be1eafa3c2bc21a09f98e3f60091fc5e81e9))

### Bug Fixes

* **core:** leave the links of an image map in the tab order ([15fcfa4](https://github.com/mbret/prose-reader/commit/15fcfa4fc5455af40bc9d1d6d76e90eec8ea6506))
* **core:** take what is off screen out of the keyboard tab order ([7bbd30f](https://github.com/mbret/prose-reader/commit/7bbd30f1a7295086fbf95082d8203f9fa536ed83))
* **enhancer-narration:** do not count a sentence that ends a page as on the next page ([d5f32d9](https://github.com/mbret/prose-reader/commit/d5f32d9035bb4202720f72490f24c0803d2648b6))


## [49.3.0](https://github.com/mbret/prose-reader/compare/v49.2.0...v49.3.0) (2026-12-17)

### Features

* **enhancer-narration:** pick a voice of higher quality in browserVoices() ([63eefdf](https://github.com/mbret/prose-reader/commit/63eefdf2b91fa76c94868fcdfae536257e1602e7))
* **react-reader:** show the chapter title above the page and the progress below it ([ae6fad1](https://github.com/mbret/prose-reader/commit/ae6fad115bb548afdf94e8d6afad77a6a6de9e8a))

### Bug Fixes

* **enhancer-narration:** prefer the region of the script that a text names ([9a8bac0](https://github.com/mbret/prose-reader/commit/9a8bac083f5136f15de5b7df299282df10e9d8bd))


## [49.2.0](https://github.com/mbret/prose-reader/compare/v49.1.0...v49.2.0) (2026-12-17)

### Features

* **core:** let a renderer say that its item has no text ([3581071](https://github.com/mbret/prose-reader/commit/3581071cd7fadbc903f7242373d540928336da69))
* **enhancer-narration:** the reader follows the narration ([3416d43](https://github.com/mbret/prose-reader/commit/3416d434c0a09a774f03968b8db7892e2590ec32))
* **front:** add a features page and an alternatives page ([8512042](https://github.com/mbret/prose-reader/commit/8512042b0a522d8a871e74aa077f256d8bf8939e))
* **front:** capture the website's screenshots of the demo with Playwright ([3bb13d6](https://github.com/mbret/prose-reader/commit/3bb13d6f67a7d00ed3011807a803faee07d1a76c))
* **front:** count the landing page's visits with Vercel Web Analytics ([be54a40](https://github.com/mbret/prose-reader/commit/be54a4046da3ef603bf172155333506e80348326))
* **front:** name prose-reader and its formats in the landing page's title ([09bad71](https://github.com/mbret/prose-reader/commit/09bad71bba86256edaf6ffc77c65717e0cbaec45))
* **front:** show six screens of the demo on the landing page ([6248427](https://github.com/mbret/prose-reader/commit/624842787470e4208e9d838dbe1fd3ff9720dbec))
* **front:** show the landing page's screenshots on a tablet and a phone ([0ee4eff](https://github.com/mbret/prose-reader/commit/0ee4effe53ef86e52882db2c80cf45681ff9c988))
* **react-reader:** show the Read aloud controls from a button of the toolbar ([a700e31](https://github.com/mbret/prose-reader/commit/a700e315d7d5d26cd973a92843104d23e53a5692))
* **react-reader:** show what an icon button is for in a tooltip ([4572fe7](https://github.com/mbret/prose-reader/commit/4572fe7091044cc9a75ee343a4b6dd987eb64605))
* **shared:** add isUntypedContentType ([a8d7fb8](https://github.com/mbret/prose-reader/commit/a8d7fb8f8c2c6f8acf238cbe84bd592ab6bdd068)), references [mbret/oboku#1110](https://github.com/mbret/oboku/issues/1110)

### Bug Fixes

* **core:** do not fetch an image for a headless render ([74241c5](https://github.com/mbret/prose-reader/commit/74241c58b8058dcfd3ad39bef0e55df4b0cfb2fb))
* **core:** parse the headless document from the page the frame loads ([94d42b4](https://github.com/mbret/prose-reader/commit/94d42b466bb150f2b7c621d80fcbd7de20dad425))
* **core:** render headless the page a text file is shown as ([98049cd](https://github.com/mbret/prose-reader/commit/98049cdf64563a1a75cbc527bbf3d47de7871af7))
* **core:** show the characters of a text file as text, not as markup ([edf44e6](https://github.com/mbret/prose-reader/commit/edf44e63c378959d5c6b2be884c9b9207cd26fbb))
* **enhancer-narration:** do not load a spine item that has no text ([c366f5e](https://github.com/mbret/prose-reader/commit/c366f5ec94a76e4d48357ac03834381ae867696f))
* **enhancer-narration:** follow the active unit from one read of its cfi ([74c46c0](https://github.com/mbret/prose-reader/commit/74c46c0caca0637779174bd23507fcceb5dd7ecb))
* **enhancer-narration:** give the state and the place of the playback in one delivery ([7d2019b](https://github.com/mbret/prose-reader/commit/7d2019bdf07309d15b96bc201d6f52179163af84))
* **enhancer-narration:** hear a request to go elsewhere while the playback has no unit ([0e5aede](https://github.com/mbret/prose-reader/commit/0e5aede27764effaa0436151c2d1a494cc14f59d))
* **enhancer-narration:** read where the active unit is when the pagination settles ([b11bdf7](https://github.com/mbret/prose-reader/commit/b11bdf72f870ddb1bdbf4c9c190e975e03c15a5c))
* **react-reader:** name the quick menu buttons after what they do ([9489f33](https://github.com/mbret/prose-reader/commit/9489f339fb9ce79f25db63efa3ec0eeddd304846))
* **react-reader:** open each external link in a new tab ([4297f22](https://github.com/mbret/prose-reader/commit/4297f22abedcf86930a082b6386fc319f1c3679d)), references [mbret/oboku#847](https://github.com/mbret/oboku/issues/847)


## [49.1.0](https://github.com/mbret/prose-reader/compare/v49.0.0...v49.1.0) (2026-12-17)

### Features

* **enhancer-narration:** paint the active unit on the page ([95dc39d](https://github.com/mbret/prose-reader/commit/95dc39ddaa55e42fb9bb9e5bb374e4af5b9b6301))
* **enhancer-narration:** paint the active unit with @prose-reader/highlight, in a color the app sets ([20e6642](https://github.com/mbret/prose-reader/commit/20e6642e2036d7c053345b0f3c71c64c637bc0cc))
* **enhancer-narration:** say how a playback ended by itself ([095e587](https://github.com/mbret/prose-reader/commit/095e5879c1c6efa523666f7608af91331327f16c))
* **enhancer-narration:** tell the sources of a playback in the call of play() ([16b48c2](https://github.com/mbret/prose-reader/commit/16b48c2d7b2a65819c89745d8ba710830c684fe9))
* **front:** read the books of the demo aloud ([7b28afa](https://github.com/mbret/prose-reader/commit/7b28afaad0a965760d5191ea054a4d50a84a4bd1))
* **react-reader:** show the controls of the narration in the quick menu ([7cbbd68](https://github.com/mbret/prose-reader/commit/7cbbd68ec6511459dca6ff65222735ac4a3d3c9e))

### Bug Fixes

* **enhancer-narration:** keep painting after a unit whose cfi cannot be read, and let the text keep its color ([5053bff](https://github.com/mbret/prose-reader/commit/5053bff9e525573f4bff564839d3ccb9b3cc3319))
* **enhancer-narration:** keep what a narration made heard through its pauses ([6e1b65b](https://github.com/mbret/prose-reader/commit/6e1b65b05dcf7f7fa7f48c18fb4a0914f506d638))
* **enhancer-narration:** paint the active unit from the read of its cfi ([21de29f](https://github.com/mbret/prose-reader/commit/21de29f8482ea9e3d221d9050c1dba0b2c9f89d3))
* **enhancer-narration:** tell the sources once the previous sound is stopped ([abfd628](https://github.com/mbret/prose-reader/commit/abfd628cae178db837ba96ce3a9577693f7f6220))


## [49.0.0](https://github.com/mbret/prose-reader/compare/v48.0.0...v49.0.0) (2026-12-16)

### ⚠ BREAKING CHANGES

* **enhancer-gestures:** @prose-reader/enhancer-gestures declares gesturx 14 as a peer dependency. Install it with `npm install gesturx@14`. The events on `gestures$` are gesturx 14 events:
  - `delay` is `deltaTime`, `deltaPointersAngle` is `rotation` (from the start of the gesture), and `pointersAverageDistance` is `distance`.
  - `velocityX` and `velocityY` of a pan, pinch or tap event are the speed over the last 100 ms. The average speed since the start is `overallVelocityX` and `overallVelocityY`.
  - On a pinch event, `distance` is the average distance between the fingers, `deltaDistance` is its change since the start, `stepDistance` is its change since the previous event, and `stepScale` replaces `deltaDistanceScale`. `event` is typed `PointerEvent | WheelEvent`.
  - The `angle` of a swipe event is the direction of the release speed.

### Bug Fixes

* **enhancer-gestures:** require gesturx 14 ([acda3c2](https://github.com/mbret/prose-reader/commit/acda3c288f939b816299e3d2b4cc76e6d239c777))


## [48.0.0](https://github.com/mbret/prose-reader/compare/v47.0.1...v48.0.0) (2026-12-16)

### ⚠ BREAKING CHANGES

* **enhancer-gestures:** @prose-reader/enhancer-gestures declares gesturx 9 as a peer dependency. Install it with `npm install gesturx@9`. gesturx 9's types need TypeScript 5.0 or later.
* **core:** `@prose-reader/core` no longer exports
  `CfiResolveHookParams`, `CfiTransformHook` or `CfiGenerateHookParams`.
* **core:** `@prose-reader/core` no longer exports `parseCfi`,
  `resolveCfi`, `generateRootCfi`, `generateCfiForSpineItemPage`,
  `generateCfiFromRange` or `getItemAnchor`. Use the methods of
  `reader.cfi`. The `ProseParsedCfi` type is still exported.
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
* **core:** `ConsolidatedResource` is a union, without `offset` and
  `spineItem`. `reader.cfi.parseCfi` returns `ProseParsedCfi | undefined`,
  without `offset`.
* **core:** `PageEntry.firstVisibleNode` is a `NodePosition`: its
  `offset` is optional.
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
* **core:** `reader.cfi.getSpineItemFromCfi` is removed. Use
  `reader.spineItemsManager.get(reader.cfi.parseCfi(cfi)?.itemIndex)`.
* **core:** `reader.cfi.parseCfi` can return `undefined`.
  `reader.cfi.resolveCfi` no longer returns `itemIndex` and `isCfiRange`.
  `ConsolidatedResource.itemIndex` and `isCfiRange` are optional.
* **core:** `reader.cfi.resolveCfi(parsedCfi)` takes the read
  itself, not `{ cfi }`.
* **cfi:** `resolve` gives a range around the elements a range CFI
  starts and ends at, when they have no offset, in place of a range from
  their first children.
* **cfi:** `resolve` gives the element, without an offset, for a
  character offset on an element step, and `(parent, index)` for the end
  of a chunk that an element ends. `generate` throws for a text offset
  outside its node and for a node outside the root element.
* **enhancer-annotations:** `RuntimeAnnotation` has `isCfiRange`.
* **cfi:** `serialize` throws for a side bias other than `a` or
  `b`.
* **cfi:** a `resolve` result has no `temporal`, `spatial`,
  `side` or `extensions`. Read them from the parsed CFI.
* **koreader:** convert a pointer between two elements to a CFI and back
* **core:** InternalNavigationAnchor.isPageElement is now
  anchor.place.isPageElement, and InternalNavigationAnchor is a union by
  state.
* **core:** ProseParsedCfi has parsed and isRootCfi. The resolveCfi
  export takes a ProseParsedCfi, and the isRootCfi export is removed: use
  reader.cfi.
* **core:** read a cfi only through parseCfi
* **enhancer-annotations:** RuntimeAnnotation is a type, and its itemIndex and
  isCfiRange are undefined when the cfi cannot be read.
* **enhancer-annotations:** RuntimeAnnotation.itemIndex and .isCfiRange are now
  annotation.parsedCfi?.itemIndex and annotation.parsedCfi?.isCfiRange.
* **cfi:** the `offset` of a `resolve` result is a `number`.
  `resolveExtensions` is removed.
* **cfi:** write a position between an element's children as its chunk step
* **cfi:** write every CFI with serialize

### Features

* **enhancer-annotations:** keep an annotation whose cfi cannot be read, in no spine item ([bcc2d33](https://github.com/mbret/prose-reader/commit/bcc2d332eef4e16781a177d0b6d5446028eb6bb5))
* **enhancer-narration:** add the engine of the browser's voices ([9d8bfe0](https://github.com/mbret/prose-reader/commit/9d8bfe006779050e3735dd8bfd38175042ee9010))
* **enhancer-narration:** add the narration enhancer and its source contract ([02ad135](https://github.com/mbret/prose-reader/commit/02ad1354e22edab6f93f88005795516063f20c39)), references [#902](https://github.com/mbret/prose-reader/issues/902)
* **enhancer-narration:** add the speech source ([ce4612a](https://github.com/mbret/prose-reader/commit/ce4612ab5893eca5473cfa955961fc3adda855d0))
* **enhancer-narration:** cut a document into the sentences a voice can speak ([101c3df](https://github.com/mbret/prose-reader/commit/101c3df0927cbd35e1052883c7041f5a72496ff1))
* **enhancer-narration:** start on the visible page, and play from a cfi ([a410260](https://github.com/mbret/prose-reader/commit/a410260b84a41b15ad86d6f6f4b397c4cd5417bc)), references [#902](https://github.com/mbret/prose-reader/issues/902)
* **highlight:** add a package that paints a range over a book ([37f836e](https://github.com/mbret/prose-reader/commit/37f836ec99fb31a2f0e8512e7a38454c2142342d))
* **react-reader:** disable the row of an annotation not found in this book, and give each row a menu to delete its annotation ([c016dcb](https://github.com/mbret/prose-reader/commit/c016dcbdd7607e719e61682778c3f20cebf2a73f))
* **react-reader:** list an annotation whose cfi cannot be read as not found, and open its drawer from its row ([52f1c87](https://github.com/mbret/prose-reader/commit/52f1c87e54fd95a297f915804cc43f7ba61b5313))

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
* **enhancer-gestures:** require gesturx 9 ([cb7a805](https://github.com/mbret/prose-reader/commit/cb7a805046039aa6b731da05abc383fcfa5f59ae))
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
* **highlight:** keep the latest highlight of a completed source, and style a draw before it emits ([494ebd1](https://github.com/mbret/prose-reader/commit/494ebd122bb0c3f262619e81ed28b321ddfd1cea))
* **highlight:** keep the styles that a caller sets on the container ([823e34c](https://github.com/mbret/prose-reader/commit/823e34c7b51e9d1d5e0732a2adfecbec7aefbc7e))
* **koreader:** convert a pointer between two elements to a CFI and back ([f3667c8](https://github.com/mbret/prose-reader/commit/f3667c815380055bba5086957072c65fb3dc2d2d))
* **react-reader:** hide the floating time while the quick menu is open ([20a5155](https://github.com/mbret/prose-reader/commit/20a5155eb17e68bf6d524bed68615d3fcdd7ff4c))
* **react-reader:** make the quick menu compact on short landscape screens ([83a8073](https://github.com/mbret/prose-reader/commit/83a8073aa2f2e69601a93eb199208ac0f79d05de))
* **react-reader:** trim the quick menu bars on every screen ([1051769](https://github.com/mbret/prose-reader/commit/105176976818cdda9aaf9e4c66b641860ae1de76))

### Performance Improvements

* **enhancer-narration:** find the start unit by binary search ([0c7138c](https://github.com/mbret/prose-reader/commit/0c7138c6fc915b8f9c09a761cfba37ee66fa3e1a))

### Code Refactoring

* **cfi:** give only the DOM position in the resolve result ([690002d](https://github.com/mbret/prose-reader/commit/690002dae65b417324dffb99f96ba84adc5b90e6))
* **cfi:** keep the steps and the offset of a path apart ([55b3b6d](https://github.com/mbret/prose-reader/commit/55b3b6d1c515a4234066146c8ca77729c87500a5))
* **cfi:** read an assertion as one token, and ignore each parameter the grammar does not allow ([6cc3983](https://github.com/mbret/prose-reader/commit/6cc39833bd93aed5ff831edd41030b8b7c2a773c))
* **cfi:** type the resolved offset as a number, and remove resolveExtensions ([1a452f9](https://github.com/mbret/prose-reader/commit/1a452f90ab69ca679e0a88e75375731e3c44055b))
* **core:** an anchor's place holds whether it is an element of the page ([e2addcf](https://github.com/mbret/prose-reader/commit/e2addcf7feb694dbae145bc2249dcc60d575e9ec))
* **core:** drop the cfi hook types that nothing uses ([b0da539](https://github.com/mbret/prose-reader/commit/b0da539d05e2f7f5022df2068918a9b4ccd48ced))
* **core:** export no cfi function that skips the cfi hooks ([1a4bb0e](https://github.com/mbret/prose-reader/commit/1a4bb0e7e77677e1c5860be460398ddbcd1e1cac))
* **core:** pass the read of a cfi as the argument of resolveCfi ([7b13d4a](https://github.com/mbret/prose-reader/commit/7b13d4a4e79270a5001905ba8056e94f4e93bf28))
* **core:** read a cfi only through parseCfi ([8aa3af6](https://github.com/mbret/prose-reader/commit/8aa3af67b69687af9e024568f40325178f4a302f))
* **core:** remove reader.cfi.getSpineItemFromCfi ([b39dc7c](https://github.com/mbret/prose-reader/commit/b39dc7c2658f22d68f35eb9f8142201b943834ec))
* **core:** type a located resource as a cfi that can be read or one that cannot ([1a34d46](https://github.com/mbret/prose-reader/commit/1a34d467e253043355ad484c08a4a6986df9083c))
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

* **core:** export getNextNodeInDocumentOrder ([42ff512](https://github.com/mbret/prose-reader/commit/42ff5124cff93760b88106534c70c9ddd67c303e))
* **enhancer-annotations:** give a new highlight the text of its range ([2cf68ed](https://github.com/mbret/prose-reader/commit/2cf68eda62efd3653bee4ee7d9b2a2078783f4c6))
* **react-reader:** show the text of a highlight in its row before it is located ([b7ca990](https://github.com/mbret/prose-reader/commit/b7ca990ba2b013ce5eaa3073a2964b983ad6a2ae))

### Bug Fixes

* **enhancer-annotations:** keep a drop cap and an image apart from the lines of text ([0e2e164](https://github.com/mbret/prose-reader/commit/0e2e164b779105a82557fbd839e22f4b8796180b))
* **enhancer-annotations:** paint the lines of a highlight's text, not the boxes of the elements it covers ([fdc3fee](https://github.com/mbret/prose-reader/commit/fdc3fee204fb755e98d476b217c7b97aa8e838ec)), references [#718](https://github.com/mbret/prose-reader/issues/718)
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
* **core:** `locateResource()` gives no page to a cfi of a reflowable
  item, other than one that names only its item, while a layout that can
  change its item is pending, unless the cfi was located on the published
  pages. `absolutePageIndex` is the page the published pages give, and is
  `undefined` until the first pages are published.
  `spine.locator._getAbsolutePageIndexFromPageIndex` is removed, and
  `ResourcesLocator.locate` is private.

  Part of [#718](https://github.com/mbret/prose-reader/issues/718), 5.2. Part of [#835](https://github.com/mbret/prose-reader/issues/835), defect 4.
* **enhancer-annotations:** `reader.annotations.highlightTap$` emits
  `{ event, annotation }` in place of `{ event, highlight }`. Read
  `annotation` where you read `highlight`.

  Part of [#835](https://github.com/mbret/prose-reader/issues/835), defects 1 and 2.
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

### Features

* **enhancer-annotations:** give the annotations of each page ([e21fa18](https://github.com/mbret/prose-reader/commit/e21fa187f70fc05c9a616ccc600762c52b09dbe0)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)

### Bug Fixes

* compare annotations by content in the pages stream, and test a highlight before a bookmark ([6da6718](https://github.com/mbret/prose-reader/commit/6da67186c494671a31f7ab1c8a2c95b223ea67b9)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **core:** begin no user scroll before the spine items are first laid out ([803d7b8](https://github.com/mbret/prose-reader/commit/803d7b8bdce5aea7e2b4db28c21a42254bb363bb))
* **core:** give a located resource a page only when the reader knows it ([cfded12](https://github.com/mbret/prose-reader/commit/cfded123853c3613416aa299ba3d0266f8da2b0a)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **core:** keep the page of a scroll when the page turn mode changes ([d8afac2](https://github.com/mbret/prose-reader/commit/d8afac2d5996f4155f6c5ce7a61ff56204852010))
* **core:** locate resources on the published pages ([407d965](https://github.com/mbret/prose-reader/commit/407d96556735419f7d70db61987b7a1542f1f6a4)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **core:** navigate at each move of a user scroll ([fafaaf3](https://github.com/mbret/prose-reader/commit/fafaaf3d0b0a9825b32539d0c325c95c854f1b45)), closes [#779](https://github.com/mbret/prose-reader/issues/779)
* **core:** open at the target when the user scrolls before the first layout ([cb3c6c7](https://github.com/mbret/prose-reader/commit/cb3c6c7ed1114b9aa3290b9eca827a14e0e5cc35))
* **core:** tell by which end a scroll came into its spine item ([0ea5eb5](https://github.com/mbret/prose-reader/commit/0ea5eb552df302798cd636de0f62696dbd30cda2))
* **core:** withdraw a located page as soon as its item unloads ([8a73d0b](https://github.com/mbret/prose-reader/commit/8a73d0b99edf5275c997fc776253165d5d7aef0f)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **enhancer-annotations:** annotate a selection or a page, and nothing without a range ([0ece142](https://github.com/mbret/prose-reader/commit/0ece142f4524ad9467bedb17a4f0b843459c3aec)), references [#835](https://github.com/mbret/prose-reader/issues/835)
* **enhancer-annotations:** clear a highlight whose cfi is no longer a range ([fcb0d83](https://github.com/mbret/prose-reader/commit/fcb0d839fe04a86fcadfb1eca6bda2b2c9e3d4f8))
* **enhancer-annotations:** complete `highlightTap$` when the reader is destroyed ([03febdd](https://github.com/mbret/prose-reader/commit/03febdd867ae316b1d0af129cf3c9d496320f51d)), references [#835](https://github.com/mbret/prose-reader/issues/835)
* **enhancer-annotations:** draw highlights without a tap subscriber, and remove them when their annotation leaves the list ([65ffa1c](https://github.com/mbret/prose-reader/commit/65ffa1c8fb021d6c2c54afdff95ae6f303cf8356)), closes [#835](https://github.com/mbret/prose-reader/issues/835), references [#718](https://github.com/mbret/prose-reader/issues/718)
* **enhancer-annotations:** find the tapped highlight of a reader mounted in a frame ([b13c313](https://github.com/mbret/prose-reader/commit/b13c313530e6579ae3231c14a5c83517257ec705)), references [#835](https://github.com/mbret/prose-reader/issues/835)
* **enhancer-annotations:** keep the two forms of createAnnotation apart ([b77a123](https://github.com/mbret/prose-reader/commit/b77a123b5870891bff79e9030b3aad26f0905abf)), references [#835](https://github.com/mbret/prose-reader/issues/835)
* **enhancer-annotations:** return only the id and cfi from createAnnotation ([2a3febe](https://github.com/mbret/prose-reader/commit/2a3febe7187e5d08e5323b0d7f16551ad49e79f7)), references [#835](https://github.com/mbret/prose-reader/issues/835) [#718](https://github.com/mbret/prose-reader/issues/718)
* **react-reader:** keep the chapters of bookmarks unloaded for the page markers ([2f91257](https://github.com/mbret/prose-reader/commit/2f912579f8bb515dc00735c564c8338ce3b3af7d)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **react-reader:** locate in the Annotations dialog only the rows of the open tab ([598338b](https://github.com/mbret/prose-reader/commit/598338b7b7438e358450aaaac657e8f852e060da)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* **react-reader:** make the rows of the dialogs buttons, so a click leaves the page's URL alone ([d6d547f](https://github.com/mbret/prose-reader/commit/d6d547fe94fbc08196fdecf2437c1eda012565bf))
* **react-reader:** navigate from a dialog row clicked before its annotation is located ([6cc2f95](https://github.com/mbret/prose-reader/commit/6cc2f954a0a22ab8465f72344b3d97e329113c9e))
* **react-reader:** require reactjrx 7 ([c657256](https://github.com/mbret/prose-reader/commit/c657256b878128235ad66d588ff1ea093e35c343)), closes [#832](https://github.com/mbret/prose-reader/issues/832)
* **react-reader:** tell a bookmark from a highlight by one rule ([f4d3f34](https://github.com/mbret/prose-reader/commit/f4d3f340498c4191defe5bc9c4f446fe97818f0b)), references [#718](https://github.com/mbret/prose-reader/issues/718) [#835](https://github.com/mbret/prose-reader/issues/835)
* ship ES modules only, and check every published package's types ([88122a6](https://github.com/mbret/prose-reader/commit/88122a6393a41e8b55b775c5507443a0c0ca72e7))
* ship the doc comments in the published declarations ([a25eefe](https://github.com/mbret/prose-reader/commit/a25eefe318ecc277931fc6c2e23fd4b933d7b6a3))

### Performance Improvements

* **enhancer-annotations:** resolve the cfi of a highlight once per document ([a68240d](https://github.com/mbret/prose-reader/commit/a68240d0715a73f4b079ea95f6cc29217c581f87))

### Code Refactoring

* **enhancer-annotations:** report the taps on highlights from their layer, as `annotation` ([29e2a65](https://github.com/mbret/prose-reader/commit/29e2a659b463039cd5e09bc076a47c6f083edeed)), references [#835](https://github.com/mbret/prose-reader/issues/835)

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
* **enhancer-annotations:** emit an empty candidates$ before the first pages ([6fdc764](https://github.com/mbret/prose-reader/commit/6fdc7645891d66870d764f8e988e71013ca90edb))
* **enhancer-gestures:** keep gestures alive when a beforeTapGesture hook gives no verdict or fails ([d9d9160](https://github.com/mbret/prose-reader/commit/d9d9160829dfda978954e20e6156a9034522281f))
* **enhancer-pdf:** report the layout errors of a page through the reader ([e7d7da5](https://github.com/mbret/prose-reader/commit/e7d7da5d9ba5507f3b1f82d9761b42a7b13ca894))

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
* **enhancer-gestures:** the enhancer needs gesturx 8 (`^8.0.0`) as a peer.
  Install it with `npm install gesturx@^8.0.0`. While the reader is
  mounted, its container has `touch-action: none !important` from the
  enhancer's stylesheet, and every element in it inherits that value: it
  wins over a `touch-action` that your app sets on the container without
  `!important`. A swipe turns the page from the speed of the finger when it
  lifts, not from the average speed of the gesture, and a gesture that
  starts on the reader goes on until the release, also outside the reader.
* **core:** the spine layout lifecycle,
  reader.spine.pages.spineLayout.lifecycle$, emits a third stage,
  { stage: "layingOut" }, between "requested" and "laidOut", as a pass starts
  to lay the spine items out. Code that takes every stage other than
  "requested" for a completed pass must check for "laidOut".

### Features

* **core:** announce when a layout pass starts to lay the spine items out ([a6c0a57](https://github.com/mbret/prose-reader/commit/a6c0a5793af0f95c13ed2fcb35cfead0cf3f4f3a))
* **enhancer-gestures:** move to gesturx 8, and set touch-action from the stylesheet ([e2d26f9](https://github.com/mbret/prose-reader/commit/e2d26f9113655cac2505dba6cf5d4ffc3593e24b))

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

### Features

* **react-reader:** accept reactjrx 5 as a peer ([8e910e7](https://github.com/mbret/prose-reader/commit/8e910e77d3d77c5691a8b9caae1fa7a73e132ff5))

### Bug Fixes

* **core:** count a slow scroll as the user's, and end a scroll when the mode changes ([d80c9bf](https://github.com/mbret/prose-reader/commit/d80c9bfc053f950c47968ad4866dfa05fe16d329))
* **core:** keep the page a scroll reached when the page turn mode changes during it ([bcde6f8](https://github.com/mbret/prose-reader/commit/bcde6f898d36807d97f87fb28e6f64156c8566fb))
* **core:** tell the user's scrolls from the reader's own by where the scroll element is ([4ab6dec](https://github.com/mbret/prose-reader/commit/4ab6decf25b13f26f79e00f21cdc28120a77063f)), references [#571](https://github.com/mbret/prose-reader/issues/571)

### Code Refactoring

* **core:** drop the destroy lifecycle of the spine items observer ([347450d](https://github.com/mbret/prose-reader/commit/347450da77083275e25e5ff8491ab672193f8d34))
* **core:** remove the item resize stream of the spine items observer ([94df441](https://github.com/mbret/prose-reader/commit/94df44143d10538afe26c90215f34c0199fd546a))


## [41.0.0](https://github.com/mbret/prose-reader/compare/v40.0.0...v41.0.0) (2026-11-10)

### ⚠ BREAKING CHANGES

* **enhancer-pdf:** getArchiveForItem takes a spine item and returns
  Observable<Archive>; the enhancer asks it only for spine items whose
  container path ends in .pdf, and the archive must stay open while the
  subscription lives. The enhancer no longer wraps getResource.
* **core:** getResource returns an Observable of URL, Response or
  undefined. The { custom: true; data: unknown } resource is removed.
* **streamer:** Streamer.accessArchive returns Observable<Archive>
  instead of Observable<{ archive, release }>. accessArchiveWithoutLock is

### Features

* **streamer:** hold an archive while accessArchive is subscribed ([701ea98](https://github.com/mbret/prose-reader/commit/701ea98fe3d73b065890912c4d60819bda7eae37))

### Bug Fixes

* **core:** keep the page of an item whose node pages are unknown ([d6ac9d2](https://github.com/mbret/prose-reader/commit/d6ac9d23412fe0912cbb040253fda793d0c2afb2))
* **core:** lay out a spine of any length without growing the call stack ([5eca85d](https://github.com/mbret/prose-reader/commit/5eca85d1f4d83ca92ae397b27e3a91e3ebfc0208)), references [#718](https://github.com/mbret/prose-reader/issues/718)
* **core:** lay the book out again after a font weight change ([7e5d849](https://github.com/mbret/prose-reader/commit/7e5d849db12a7b5b835f427a8b78dba66990adf0))
* **core:** restore to the reading position after a layout that keeps a chapter's size ([6ee33b3](https://github.com/mbret/prose-reader/commit/6ee33b32d1b728392bdb060601d322105bb0f772)), closes [#689](https://github.com/mbret/prose-reader/issues/689)
* **core:** tell a page's element anchor apart where the anchor is made ([e022ba9](https://github.com/mbret/prose-reader/commit/e022ba9ae1eea77bbb6c89ccc07104072ec3665b))
* **enhancer-pdf:** hold the pdf archive while the reader renders it ([af16fc5](https://github.com/mbret/prose-reader/commit/af16fc5164de93a1e90e7bda40c3e0f8ab0f6a03))
* **enhancer-pdf:** take no hold on a pdf archive once the reader is destroyed ([1678a6a](https://github.com/mbret/prose-reader/commit/1678a6ad5e773bc6f8f06fb13f2fb3456209593c))
* **streamer:** serve the last manifest onManifestSuccess emits ([01902b1](https://github.com/mbret/prose-reader/commit/01902b11963a9836f16716d880d6772239ee6477))

### Code Refactoring

* **core:** drop the custom resource of getResource ([619767f](https://github.com/mbret/prose-reader/commit/619767f8f193aebfbcc246c4e8a958b66130f97f))


## [40.0.0](https://github.com/mbret/prose-reader/compare/v39.0.0...v40.0.0) (2026-11-05)

### ⚠ BREAKING CHANGES

* **core:** `reader.viewport.hasResizedSinceLayout()` is renamed
  `hasNewSizeSinceLayout()`, and is false while the viewport has no size.
  A reader whose viewport has no size neither lays out, navigates, nor
  loads until it has one: a test in jsdom or happy-dom stubs its size.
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
* **core:** SettingsManager.getDefaultSettings() is protected. Read
  the defaults from settings.defaults instead, such as
  reader.gestures.settings.defaults.
* **core:** SettingsManager.getDefaultSettings() is protected. Read
  the defaults from settings.defaults instead, such as
  reader.gestures.settings.defaults.

### Features

* **core:** expose each setting's declared default as settings.defaults ([77fa1fc](https://github.com/mbret/prose-reader/commit/77fa1fc3dd77c583a61af211f97811052ff201a5))
* **core:** expose each setting's declared default as settings.defaults ([3a56303](https://github.com/mbret/prose-reader/commit/3a563030f6c849b3d61bb3ec8876cbdef5d57253))
* **front:** follow the color mode with defaultSettings in the demo ([0126c88](https://github.com/mbret/prose-reader/commit/0126c88f5a83335a8a38ace7fa6e6a79035d32ea))
* **front:** leave the demo's theme to the reader's default ([3d2a1ec](https://github.com/mbret/prose-reader/commit/3d2a1ec282f1fd9c3ed36431623a12f9d33cc31b))
* **metadata-fetcher:** fetch the details of accepted matches ([72b835a](https://github.com/mbret/prose-reader/commit/72b835a3e8fd2055fba8728123146a25b6a7e38b))
* **metadata-fetcher:** give Google Books matches the largest cover ([adbb121](https://github.com/mbret/prose-reader/commit/adbb121c925f4f62cb8c8c98ab742262e567504c))
* **react-reader:** add Default and Same as global, and defaultSettings ([d0477dd](https://github.com/mbret/prose-reader/commit/d0477dd433d3cbefacf72c6e63ae01e986891cec)), closes [#677](https://github.com/mbret/prose-reader/issues/677)
* **react-reader:** create the reader in ReactReaderProvider, and show it in ReactReader ([75fdb03](https://github.com/mbret/prose-reader/commit/75fdb03e507db5d3956264a1203c0b6d68efa7d2))
* **react-reader:** keep the reader while an Activity hides ReactReader ([17c2276](https://github.com/mbret/prose-reader/commit/17c227664f615a767b76399158dd09bbefd00bfe)), references [#684](https://github.com/mbret/prose-reader/issues/684)
* **react-reader:** offer Default or Same as global in the font size dialog ([87b5c5e](https://github.com/mbret/prose-reader/commit/87b5c5ecaa23cabdd01d9a0d8843e8f7a510ddd1))

### Bug Fixes

* **core:** forward a hidden frame's pointer events at finite coordinates ([f88b7db](https://github.com/mbret/prose-reader/commit/f88b7dbc7abb86cd803a4034e49eebac9ceb081d))
* **core:** hold a navigation while the viewport has no size ([fb947c7](https://github.com/mbret/prose-reader/commit/fb947c7c5ab7b284a6c4bdf65ba05e90f0711927))
* **core:** keep the last layout while the viewport has no size ([87266bf](https://github.com/mbret/prose-reader/commit/87266bf82446468fbaec55f7e477f71e0f887682)), closes [#684](https://github.com/mbret/prose-reader/issues/684)
* **metadata-fetcher:** complete only the best accepted match, and mark its failure ([30894a6](https://github.com/mbret/prose-reader/commit/30894a6c1450c8e123f0845c4e064eab8291ca45))
* **metadata-fetcher:** test the acceptance gate on details, and correct the docs ([9ae6f1f](https://github.com/mbret/prose-reader/commit/9ae6f1fa3d3be44a4b72a4d574273c9b7a19cb99))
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

* **core:** load a chapter once its stylesheets and the fonts its text uses are in ([502fae4](https://github.com/mbret/prose-reader/commit/502fae4c05d604537212a53babdb24c0e8f67121)), closes [#593](https://github.com/mbret/prose-reader/issues/593)
* **core:** make a lazy image with only a srcset eager, and wait for it ([972c1de](https://github.com/mbret/prose-reader/commit/972c1de61e2923398fbbf3da91b029eb1cb13f54))
* **core:** stop waiting for a font that is not in after 5 seconds ([a71156b](https://github.com/mbret/prose-reader/commit/a71156b587d314093a8f0a41d63ceb73204d0770))
* **core:** wait for a chapter's lazy images when it loads by url ([2ae83e0](https://github.com/mbret/prose-reader/commit/2ae83e0c7922b3f8f24b7652796100b2f066dd90))
* **enhancer-pdf:** hand the frame to waitForFrameReady once the text layer is rendered ([330ea19](https://github.com/mbret/prose-reader/commit/330ea19922046a207e88d3aec802df0bd74f7810))
* **react-reader:** hide the floating progress while react-reader's own quick menu is open ([13ed78c](https://github.com/mbret/prose-reader/commit/13ed78c3a0b5c8f3cb05e59123d8c6d10d9b3e25))
* **react-reader:** keep the quick menu uncontrolled when the app only listens to it ([a272851](https://github.com/mbret/prose-reader/commit/a272851cfcade94baf124af13bb9f52013a0a9bd))
* **react-reader:** throw when useReader runs outside ReactReader, and accept a declared reader that can be undefined ([4e37c68](https://github.com/mbret/prose-reader/commit/4e37c68185e95fc200c147f888ecebd1c980f3bb))
* **react-reader:** write every provider prop into the context, so a dropped prop goes back to undefined ([a1e0804](https://github.com/mbret/prose-reader/commit/a1e08040002afe338cd7f4df4a2896d076d22506))


## [38.0.1](https://github.com/mbret/prose-reader/compare/v38.0.0...v38.0.1) (2026-11-03)

### Bug Fixes

* **core:** load the chapters a zoomed scrolled book shows ([5d492a7](https://github.com/mbret/prose-reader/commit/5d492a751d69bfe2c8e22a4d9db0c4bd1ab16e87))
* **core:** measure where a transform takes the viewport for its visible slice ([cfa6013](https://github.com/mbret/prose-reader/commit/cfa601341426ea191503ba0c0adde16becd6caee))
* **enhancer-pdf:** leave the items it does not serve to the reader's getResource ([7bf2ef3](https://github.com/mbret/prose-reader/commit/7bf2ef3578df6a7f18b37feb7d16ab308dd9d1f8))
* **enhancer-pdf:** serve an item by the last answer of getArchiveForItem ([c45db7f](https://github.com/mbret/prose-reader/commit/c45db7fb6d71d055564280762be3ec58a114a7b8))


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
* **react-reader:** add a theme menu ([f706b0a](https://github.com/mbret/prose-reader/commit/f706b0a1216c6877f9559832499bace4d12e2704))

### Bug Fixes

* **core:** keep pagination settled and the loader measuring through a later chapter's layout ([13c62e9](https://github.com/mbret/prose-reader/commit/13c62e9817d894922e83aabbea3a33008a0cf1b7))
* **core:** wait for the layout of every item the loader shows ([d6917f5](https://github.com/mbret/prose-reader/commit/d6917f5aa7c0903fe83a8feddd966820548f9171))
* **metadata-fetcher:** compare identifiers only within a shared namespace ([697b34f](https://github.com/mbret/prose-reader/commit/697b34f202ad12c180b435270570950a4205d2b9))
* **metadata-fetcher:** compare UUIDs and URNs in their own namespace ([5595b91](https://github.com/mbret/prose-reader/commit/5595b9144e70755988b5e4b8a1a1869c191631e6))
* **metadata-fetcher:** leave a blank-scheme URN unscoped, and compare URNs as RFC 8141 does ([dea0dff](https://github.com/mbret/prose-reader/commit/dea0dff6217f2ab943f68606386b9b9aa37f147d)), references [#623](https://github.com/mbret/prose-reader/issues/623)
* **metadata-fetcher:** release the body of a response nobody reads ([2585fcf](https://github.com/mbret/prose-reader/commit/2585fcf88fb93a04836e0f38ef50ef9e5dbf4798))

### Code Refactoring

* **metadata-fetcher:** stop copying the input identifier onto candidates ([4dbc7e2](https://github.com/mbret/prose-reader/commit/4dbc7e2ccfa1186e7956711d7d9d12f7aabc184d))


## [37.0.0](https://github.com/mbret/prose-reader/compare/v36.0.0...v37.0.0) (2026-11-02)

### ⚠ BREAKING CHANGES

* **core:** `reader.theme` (`set`, `get`, `$.theme$`) and the
  `ThemeEnhancerOutput` type are removed. Use `reader.settings` instead.
* **core:** `reader.zoom.enter()` no longer takes `element`. It had
  no effect, so remove it from the calls that pass it.
* **enhancer-gestures:** the gestures settings no longer have
  `fontScalePinchEnabled`, `fontScalePinchThrottleTime`,
  `fontScaleMinScale` and `fontScaleMaxScale`, and a pinch never changes
  `fontScale`. Remove those settings from the options and the
  `gestures.settings.update()` calls you pass. To resize text with a
  pinch, set `zoomMaxScale` to `1`, so that a pinch never zooms, and
  update `fontScale` from the pinch events of `reader.gestures.gestures$`.

### Features

* **archive-reader:** read a UUID in any spelling, and parse a URN ([7153d5d](https://github.com/mbret/prose-reader/commit/7153d5daf56a862071b5e8621ed466c97d8db461))
* **core:** make the theme a reader setting ([e02ffbf](https://github.com/mbret/prose-reader/commit/e02ffbfe3ed86e6f1049e6a12b535545966b1f25))
* **react-reader:** manage the reader's theme like its other settings ([87bbd38](https://github.com/mbret/prose-reader/commit/87bbd38b6ab544ca90455c5f8aff09d9414612c8))
* **react-reader:** manage the theme with the other reader settings ([9e577ef](https://github.com/mbret/prose-reader/commit/9e577efd2f4f50e951b62d517668c85856674f1f))
* **react-reader:** write the theme into the reader without waiting ([1a607b1](https://github.com/mbret/prose-reader/commit/1a607b19ddc0985e854a8d333ea646144b4d8dd0))

### Bug Fixes

* **core:** know where a page turn or a cfi lands while a later chapter's layout is pending ([fa3e776](https://github.com/mbret/prose-reader/commit/fa3e776a14f37972d80ebb76a45b3cd187d41991))
* **enhancer-gestures:** make a pinch only zoom ([c9d3f4b](https://github.com/mbret/prose-reader/commit/c9d3f4b6e9b7dc483ca48f632c0cf0f44189da7c)), closes [#654](https://github.com/mbret/prose-reader/issues/654)
* **enhancer-gestures:** report a pinch's start and end on gestures$ ([ecb5bb7](https://github.com/mbret/prose-reader/commit/ecb5bb7d9049c4dd27a5c3bb7d0ae8b52acf2754)), references [#654](https://github.com/mbret/prose-reader/issues/654)

### Code Refactoring

* **core:** drop the element option of the zoom ([c8e782b](https://github.com/mbret/prose-reader/commit/c8e782b2c34b38db469c57703e99cadb7fcea671))


## [36.0.0](https://github.com/mbret/prose-reader/compare/v35.0.1...v36.0.0) (2026-10-29)

### ⚠ BREAKING CHANGES

* **archive-reader:** `KnownMetadataIdentifierScheme` and
  `InferredIdentifierScheme` gain `UUID` and `URN`; an exhaustive switch
  over either must handle them. An untyped `urn:uuid:` or bare UUID now
  resolves to `UUID` rather than `Unknown` (or, for some, `ISBN` or
  `GTIN`), any other untyped URN to `URN`, and `urn:isbn:` to `ISBN`
  when its value is a valid ISBN, `URN` otherwise.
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
* **front:** answer whether books can be protected with DRM ([3fa9c49](https://github.com/mbret/prose-reader/commit/3fa9c49e173a6ddae10c9b9775b6262a03698490))
* **front:** let the demo open uploaded PDFs ([c1b28df](https://github.com/mbret/prose-reader/commit/c1b28df4aae8b6d832e9f07d5a244f96ad151676))
* **front:** open the demo on its book list ([7bc8565](https://github.com/mbret/prose-reader/commit/7bc8565f260b982bed086ea0038ea7c0c92e26d8))
* **front:** say prose renders any format and serves books from anywhere ([d36a1b4](https://github.com/mbret/prose-reader/commit/d36a1b4c643465d203de773dfe1824ca9455621b))

### Bug Fixes

* **archive-reader:** infer a URN's scheme only from a URN RFC 8141 allows ([767a524](https://github.com/mbret/prose-reader/commit/767a524f43636718fe56c977a0a7af13893073af))
* **archive-reader:** read URN and UUID identifiers by their namespace ([965a755](https://github.com/mbret/prose-reader/commit/965a755004bf0ea599365a1456db03cdf6ed49bd))
* **core:** end every settings subscriber on an update made on an emission ([be313fd](https://github.com/mbret/prose-reader/commit/be313fd1eb69be9f0633372bfeecef9b4d93a133))
* **core:** export SpineLayoutLifecycleEvent from the package ([1eaafb3](https://github.com/mbret/prose-reader/commit/1eaafb3cb0c4a60c773c5a609b9a5e7e6c21b355))
* **core:** keep a default over a setting given as undefined ([818c6f8](https://github.com/mbret/prose-reader/commit/818c6f80cfe2c9aebfe3ea7be31c1f94bff53f0d))
* **core:** keep the enhancers' settings in the reader's settings manager ([e8e29ca](https://github.com/mbret/prose-reader/commit/e8e29ca7c4e01b8cbddf47f05901a700986bf12a))
* **enhancer-gestures:** cap the pinch step that enters a zoom at zoomMaxScale ([1ee516d](https://github.com/mbret/prose-reader/commit/1ee516da77c9e57a76a41d7d9512c3859463fddb))
* **front:** drop what the demo's home screen leaves behind ([bf503ec](https://github.com/mbret/prose-reader/commit/bf503ec910456d54834a2fb12a7687ad0cd2cca7))
* **front:** keep the social card readable at preview size ([c2140b4](https://github.com/mbret/prose-reader/commit/c2140b4f6c7c111af260f2c83c1cfe24466095ef))
* **front:** say PDF is the exception in the DRM answer ([8ffe066](https://github.com/mbret/prose-reader/commit/8ffe066c94efbe7094c57d68075569cb932f15fc))
* **front:** stop saying a streamer serves PDFs ([0d80cde](https://github.com/mbret/prose-reader/commit/0d80cde51162ae75ebebca7a7f7926a8fae75ef7))
* keep the website and docs descriptions short enough for search results ([0d7f305](https://github.com/mbret/prose-reader/commit/0d7f30528e4a4f5d7e556438abe6bd80e753da1d))
* list the recommended places to serve books first ([41d4083](https://github.com/mbret/prose-reader/commit/41d408310c42a7557d33d26f2b1a6380c3d8407e))
* say you can extend prose to more formats ([c1f6348](https://github.com/mbret/prose-reader/commit/c1f6348963857b6915bb72342e46765b9e3207c9))

### Code Refactoring

* **core:** give the spine a state, with its element and the first item awaiting layout ([28efcd4](https://github.com/mbret/prose-reader/commit/28efcd41a9ed7dca52617cdb444b87667fea270a))
* **core:** track which items a pending layout can change ([fd97b2d](https://github.com/mbret/prose-reader/commit/fd97b2dde0837075ca22b9d9ed0791236fb37eb2)), references [#595](https://github.com/mbret/prose-reader/issues/595)
* **core:** type extend from its receiver and merge the computed settings in the base ([72a65d1](https://github.com/mbret/prose-reader/commit/72a65d1e7fdb73f94c465d50ae4149e86a0cf577))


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

* **core:** complete a located resource when the reader is destroyed before the locator sets up ([9777e93](https://github.com/mbret/prose-reader/commit/9777e93f763c2d101de0f44a53d96fce58cbea62))
* **core:** count a chapter as loaded once its pictures have loaded ([f9cea4e](https://github.com/mbret/prose-reader/commit/f9cea4e5698f1bad9b66081530eea8afa53d71a9))
* **core:** guard the locator's locate method against destroy itself ([7aed056](https://github.com/mbret/prose-reader/commit/7aed0563b9d2c7a0c614d51b0fd92f9fcd064601))
* **react-reader:** show in a scope's tab the value that scope applies ([98b29df](https://github.com/mbret/prose-reader/commit/98b29dffcdb68cd39329605e6257b31b37ebd1e4))
* **react-reader:** write a setting into the reader at once, the font scale once per drag ([1c0d2fa](https://github.com/mbret/prose-reader/commit/1c0d2fabf54d3adbe2e5b94ab2bc772e72b475f4))


## [34.0.0](https://github.com/mbret/prose-reader/compare/v33.0.0...v34.0.0) (2026-10-24)

### ⚠ BREAKING CHANGES

* **deps:** `@prose-reader/core` is now a peer dependency of
  `@prose-reader/enhancer-gallery`, `enhancer-audio`, `enhancer-gestures`
  and `enhancer-search`. Install the core the enhancer was released with,
  or a later one of the same major: npm refuses to install the enhancer
  next to any other, and pnpm and yarn report an unmet peer, where a
  second core used to be installed.
* **core:** the reader no longer exposes its spine items loader,
  `reader.spine.spineItemsLoader` in 32.x. Call
  `reader.keepSpineItemLoaded(spineItem)` for each spine item instead of
  its `forceOpen(spineItems)`: it takes an index, an id or a SpineItem,
  and its release releases once however many times it is called.
  `reader.destroy()` destroys the loader.

### Features

* **metadata-fetcher:** export the default minScore ([4c8a88c](https://github.com/mbret/prose-reader/commit/4c8a88c62db3c4e4e7e06674fe466b1fcbc1307a))

### Bug Fixes

* **core:** complete navigationAgainstCurrentLayout$ when the reader is destroyed ([1e6d55e](https://github.com/mbret/prose-reader/commit/1e6d55e744429306bd0ee5b582c59459e9b16f7a))
* **core:** complete the items observer's streams when the reader is destroyed ([9edabc2](https://github.com/mbret/prose-reader/commit/9edabc2f8a9c6f0b63080caba09f8a040f1aca11))
* **core:** release the container's listeners when the reader is destroyed ([f2f9191](https://github.com/mbret/prose-reader/commit/f2f9191594b2636982c9ae3f8fbba461462c2d49))
* **core:** stop a located resource's consolidation when the reader is destroyed ([97ffe0e](https://github.com/mbret/prose-reader/commit/97ffe0e057d2efd340491a3238f410f513410887))
* **core:** stop the spine's layout work when the reader is destroyed ([a05c988](https://github.com/mbret/prose-reader/commit/a05c9882ccacb9d00133a5bdfca009b528e37f79))
* **core:** void the navigation being reported when a subscriber requests a layout ([a0f89f0](https://github.com/mbret/prose-reader/commit/a0f89f0d8f38631249014e4c71c239e927a9c255))
* **deps:** make @prose-reader/core a peer of the gallery, audio, gestures and search enhancers ([8591888](https://github.com/mbret/prose-reader/commit/8591888fa3b9bdd07100e75a02cbab6e49279321)), references [#597](https://github.com/mbret/prose-reader/issues/597)
* **enhancer-gestures:** complete the gesture stream for a subscriber arriving after destroy ([7fc1aee](https://github.com/mbret/prose-reader/commit/7fc1aeea73d1b349db593b1871782b408728f9b8))
* **enhancer-gestures:** release the container when the reader is destroyed ([391c506](https://github.com/mbret/prose-reader/commit/391c506e9703555db53de6cf3aa7a40b2d275be7))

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

### Bug Fixes

* **enhancer-gallery:** paint the reader's theme behind a snapshot's page ([fb90d5f](https://github.com/mbret/prose-reader/commit/fb90d5f923fb5b69d12ed736986238f46031ebce))

### Code Refactoring

* **core:** let the navigator own which navigation holds on the current layout ([0c102de](https://github.com/mbret/prose-reader/commit/0c102dee8e542a4fbcdadca0f85bde4d1569d262)), closes [#596](https://github.com/mbret/prose-reader/issues/596)


## [32.0.0](https://github.com/mbret/prose-reader/compare/v31.0.0...v32.0.0) (2026-10-21)

### ⚠ BREAKING CHANGES

* **react-reader:** `@prose-reader/react-reader` takes `react` and
  `react-dom` 19.x as peer dependencies.
* `@prose-reader/react-reader` takes `reactjrx` 2.x as a
  peer dependency. Apps using it upgrade reactjrx to 2.x.

### Bug Fixes

* **core:** measure the preload window from the navigation restored onto the current layout ([b993200](https://github.com/mbret/prose-reader/commit/b993200caf3aaa784c545c6f86b42f991b253e31))
* **core:** preload the chapters around a position only once the layout is current ([197e0b3](https://github.com/mbret/prose-reader/commit/197e0b3ac2abfc4bdcc360e0553fcbbca0f6b10b))

### Miscellaneous Chores

* move to reactjrx 2 ([c56bc9e](https://github.com/mbret/prose-reader/commit/c56bc9e2c405139f1a374cc25080317d98eddd13))
* **react-reader:** require React 19 ([20c3548](https://github.com/mbret/prose-reader/commit/20c3548ec93de85e177dae6ca8ca7720432c30bd))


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


## [30.3.0](https://github.com/mbret/prose-reader/compare/v30.2.0...v30.3.0) (2026-10-21)

### Features

* **front:** give the website a link preview and structured data ([545e7aa](https://github.com/mbret/prose-reader/commit/545e7aa98a14b8191f922481634f7cb1d60c29ef))
* **front:** list the website's pages in a sitemap ([9c1764f](https://github.com/mbret/prose-reader/commit/9c1764f5566ee153d4c188e5b575d6638471433b))
* **front:** redirect demo.prose-reader.com to the demo ([cf078df](https://github.com/mbret/prose-reader/commit/cf078dfcdf710650613a3631455e641953092cfd))
* **metadata-fetcher:** export FETCHED_METADATA_VERSION ([86e8f72](https://github.com/mbret/prose-reader/commit/86e8f720dc3eabd7021f200ec5ae22b6fc55f575))

### Bug Fixes

* **docs:** redirect prose-reader-docs.vercel.app to doc.prose-reader.com ([e77cb3d](https://github.com/mbret/prose-reader/commit/e77cb3d0cefbea007323c335448b312f77dcd44c))
* **front:** answer unknown paths with a 404 page ([030ba0e](https://github.com/mbret/prose-reader/commit/030ba0e294fa4a2957d43adf0aea900d4562a033))
* **front:** give each feature card's link a text of its own ([68bb335](https://github.com/mbret/prose-reader/commit/68bb33560298e50c69799cfa4d9885eaf604ddd4))
* **front:** keep the books the demo opens out of search results ([a19c8a8](https://github.com/mbret/prose-reader/commit/a19c8a845a17ed0e471822c24270f2bfc46bb29c))
* **front:** serve each page of the website at one URL ([d0e41dd](https://github.com/mbret/prose-reader/commit/d0e41dd6cc079b082071a7be6ef1e4627b1be8a2))

### Performance Improvements

* **docs:** serve the screenshots as WebP, at the size they are shown ([c7d1395](https://github.com/mbret/prose-reader/commit/c7d13956d9254ac6a4a53af51d9db3f85d66d7d0))
* **front:** load the landing page's fonts along with its script ([273108f](https://github.com/mbret/prose-reader/commit/273108f038a885e166e6e2e8c5f1bec3aa58f811))
* **metadata-fetcher:** let bundlers drop what the imports do not reach ([2bd393c](https://github.com/mbret/prose-reader/commit/2bd393c68d78a9e686165ac666e1c7ff4aea5d89))


## [30.2.0](https://github.com/mbret/prose-reader/compare/v30.1.2...v30.2.0) (2026-10-20)

### Features

* **core:** give a spine item's loaded document ([689e50d](https://github.com/mbret/prose-reader/commit/689e50d7dd3b4a04ca32e5ab38c9e70ea370aee9))

### Bug Fixes

* **core:** end a spine item's loaded document when it is destroyed ([269edce](https://github.com/mbret/prose-reader/commit/269edceb827dcb4f3e502f0779273e1ee72f134b))
* **core:** resolve a cfi only into its item's loaded document ([9968556](https://github.com/mbret/prose-reader/commit/9968556d4d0c00c7f8cb2c4e634e5d19a52476e5)), closes [#499](https://github.com/mbret/prose-reader/issues/499)


## [30.1.2](https://github.com/mbret/prose-reader/compare/v30.1.1...v30.1.2) (2026-10-20)

### Bug Fixes

* **enhancer-search:** fold case outside the BMP when matching ([571a4a1](https://github.com/mbret/prose-reader/commit/571a4a133a3a4e7af177c191ca822b2b081952d7))
* **enhancer-search:** match the search text literally ([cc19223](https://github.com/mbret/prose-reader/commit/cc192231cee81eedf3738129a6081f8dec480a1c))


## [30.1.1](https://github.com/mbret/prose-reader/compare/v30.1.0...v30.1.1) (2026-10-19)

**Note:** Version bump only for package @prose-reader/root





## [30.1.0](https://github.com/mbret/prose-reader/compare/v30.0.0...v30.1.0) (2026-10-19)

### Features

* **enhancer-koreader:** open a reader at a KOReader progress ([66aa7cc](https://github.com/mbret/prose-reader/commit/66aa7cc79ac1ad4894dcd391daf2ef73ab76606c)), closes [#567](https://github.com/mbret/prose-reader/issues/567)


## [30.0.0](https://github.com/mbret/prose-reader/compare/v29.0.0...v30.0.0) (2026-10-19)

### ⚠ BREAKING CHANGES

* **enhancer-koreader:** `reader.koreader.cfiToXPointer(cfi)` is replaced by
  `reader.koreader.cfiToProgress(cfi)`, which returns the same xpointer for
  an EPUB and a page number, such as "12", for a PDF or a comic archive.
  `reader.navigation.goToXPointer(xpointer)` is replaced by
  `reader.navigation.goToKoreaderProgress(progress)`, and the
  `{ type: "xpointer" }` navigation target and `XPointerNavigationTarget` by
  `{ type: "koreaderProgress" }` and `KoreaderProgressNavigationTarget`.
  The form follows the manifest's `mediaType`: a book of unknown type,
  `application/octet-stream`, such as one opened from an archive with no
  `filename`, no `encodingFormat` and no `META-INF/container.xml`, has no
  progress, nor has a plain ZIP the app does not give a comic's media type.

### Features

* **enhancer-koreader:** give the KOReader progress of any book ([4c10a15](https://github.com/mbret/prose-reader/commit/4c10a15b1f5701b732f59b2ae9f34f178131f424)), references [#535](https://github.com/mbret/prose-reader/issues/535)
* **koreader:** tell the form of a book's progress ([3c169c5](https://github.com/mbret/prose-reader/commit/3c169c5cf442abe6c46962237fb3ce9437b2885f))

### Bug Fixes

* **front:** center the landing footer on a phone ([f76f438](https://github.com/mbret/prose-reader/commit/f76f4381cc999fd502d61c9cdb60985a9732b896))
* **front:** set the landing footer's name and license on one baseline ([4b01cd2](https://github.com/mbret/prose-reader/commit/4b01cd222c72a268066d204f1dc99efd616e26e3))


## [29.0.0](https://github.com/mbret/prose-reader/compare/v28.2.0...v29.0.0) (2026-10-19)

### ⚠ BREAKING CHANGES

* **archive-reader:** `getArchiveOpfInfo(archive)`, which returned the first
  `.opf` record as `{ data, basePath }`, is replaced by the asynchronous
  `getArchiveOpfRecord(archive)`, which returns the record of the package
  document the container file lists. `readArchiveOpf(archive)` still
  gives the parsed package document with its `basePath`.

### Features

* **front:** renovate the landing page, as a page of its own ([afd7827](https://github.com/mbret/prose-reader/commit/afd782753357f4f5a772b63ad6794f40bea6d5d1))

### Bug Fixes

* **archive-reader:** leave out a container file's elements of other namespaces ([ddd22c4](https://github.com/mbret/prose-reader/commit/ddd22c47819e6280d3289ae9466824b659fc6142))
* **archive-reader:** read the package document the container file lists ([1c7145a](https://github.com/mbret/prose-reader/commit/1c7145aeee46b978e80b9e0216372e9732e94b35))
* **front:** center the mark on the name in the landing header and footer ([8e477d9](https://github.com/mbret/prose-reader/commit/8e477d98a20b9872a78c2e9781b2079228b9d579))
* **front:** draw the landing wordmark from the brand logo ([323f278](https://github.com/mbret/prose-reader/commit/323f278c511ed7ac822b5c87b229ce67d493be1f))
* **front:** show the reader setup without getResource on the landing page ([2829e49](https://github.com/mbret/prose-reader/commit/2829e49d4083f968f62126524ddd809306848243))


## [28.2.0](https://github.com/mbret/prose-reader/compare/v28.1.0...v28.2.0) (2026-10-19)

### Features

* **streamer:** make the archive key optional ([e8fad96](https://github.com/mbret/prose-reader/commit/e8fad96c724b54eac8a63db8de288110cb570bd3))


## [28.1.0](https://github.com/mbret/prose-reader/compare/v28.0.0...v28.1.0) (2026-10-19)

### Features

* **archive-reader:** export the resolution of a book's references ([6526b47](https://github.com/mbret/prose-reader/commit/6526b47fc05ad5432ed2af2d66cac5aaa03ec3e9))
* draw the prose mark, and show it in the readme ([e372fc7](https://github.com/mbret/prose-reader/commit/e372fc7810d3cdb06c9dea633c14cc6f9a54822e))
* **front:** serve the prose mark as the favicon ([0cd1d58](https://github.com/mbret/prose-reader/commit/0cd1d585497fa3acd8acdf64a57f575519389eb0))

### Bug Fixes

* center the mark on the name in the wordmarks ([dcfb409](https://github.com/mbret/prose-reader/commit/dcfb4093c35c5dac24ad273b6778665e5fcb67ef))
* **streamer:** find a resource's declared media type by its record ([01ac289](https://github.com/mbret/prose-reader/commit/01ac289b475d10c8e7dac7038f98b3a53f8f120f))
* **streamer:** rebase an EPUB manifest item as its spine item ([dc51a27](https://github.com/mbret/prose-reader/commit/dc51a27d0248d12e53cbf28678ba705471a46112))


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

### ⚠ BREAKING CHANGES

* **streamer:** `Manifest.spineItems[].containerUri` is required. A
  manifest built by hand states the uri of the archive record each spine
  item shows. Manifests generated by the streamer carry it. A manifest
  saved before this release lacks it: generate it again.

### Features

* **streamer:** carry each spine item's archive record in the manifest ([269ad72](https://github.com/mbret/prose-reader/commit/269ad72fc36650f0a76b9d6e794536438411da38)), references [#413](https://github.com/mbret/prose-reader/issues/413)

### Bug Fixes

* **archive-reader:** resolve an escaped href to the record it names ([36886cf](https://github.com/mbret/prose-reader/commit/36886cf05007bcb816ed35139f58c172c3f04d61))
* **enhancer-pdf:** render the page each spine item names, past the tenth ([8008a98](https://github.com/mbret/prose-reader/commit/8008a98db02fb5bb114b3193ae24249a260f82af))
* **streamer:** name each audiobook track after its own archive record ([c3bfbd4](https://github.com/mbret/prose-reader/commit/c3bfbd4fdbaf1dc3f8f20b05362b7e1ab4ef4d37))


## [26.0.0](https://github.com/mbret/prose-reader/compare/v25.1.0...v26.0.0) (2026-10-19)

### ⚠ BREAKING CHANGES

* **streamer:** `Manifest.mediaType` is required. A manifest built by
  hand states the media type of the book it stands for,
  `application/octet-stream` when it is none. Manifests generated by the
  streamer carry it. A manifest saved before this release lacks it:
  generate it again.

### Features

* **archive-reader:** resolve the media type of the book file ([cfd4a08](https://github.com/mbret/prose-reader/commit/cfd4a08e56a06633c4cc2d97c5f427be39c4a7f8))
* **streamer:** carry the book's media type in the manifest ([a3aa009](https://github.com/mbret/prose-reader/commit/a3aa0091c0444ded166ed7e3b1a86b0bfacae650))


## [25.1.0](https://github.com/mbret/prose-reader/compare/v25.0.1...v25.1.0) (2026-10-10)

### Features

* **koreader:** compute the digests KOReader files reading positions under ([c550d66](https://github.com/mbret/prose-reader/commit/c550d66055a22fe697d6ed7d5587e7fab649dcb9))
* **shared:** move the md5 out of @prose-reader/koreader ([a7f37ee](https://github.com/mbret/prose-reader/commit/a7f37ee864f33d9232f8eb05cae4bcf5b2d1cab5))

### Bug Fixes

* start every watcher in start and start:lib ([e527d17](https://github.com/mbret/prose-reader/commit/e527d1746f65c96269dcdd88502a9624c7192588))


## [25.0.1](https://github.com/mbret/prose-reader/compare/v25.0.0...v25.0.1) (2026-10-10)

### Bug Fixes

* declare the MIT license in every published package ([fefd424](https://github.com/mbret/prose-reader/commit/fefd424c2bf8aba9e925ffb1022fa9ef3a08b15d))


## [25.0.0](https://github.com/mbret/prose-reader/compare/v24.0.0...v25.0.0) (2026-10-10)

### ⚠ BREAKING CHANGES

* **gestures:** @prose-reader/enhancer-gestures requires gesturx 2,
  and Node >=22.12 when loaded on Node. Apps on gesturx 1 upgrade it
  alongside; its API is unchanged. `import` and bundler builds are
  unaffected.

### Features

* **gestures:** require gesturx 2 ([4697012](https://github.com/mbret/prose-reader/commit/46970125ff1de1ca15c523db53b057cb4e2b79d9))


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

### ⚠ BREAKING CHANGES

* **enhancer-koreader:** `reader.navigation.readingPositionXPointer$` is removed.
  Convert `readingPosition$`'s `cfi` with `reader.koreader.cfiToXPointer`, which
  returns `undefined` for a place in a chapter that is not loaded, or a cfi
  naming nothing in the book. `rxjs` is no longer a peer dependency of
  `@prose-reader/enhancer-koreader`.

### Features

* **enhancer-koreader:** convert a cfi to an xpointer on demand, not the reading position as a stream ([3c8d019](https://github.com/mbret/prose-reader/commit/3c8d019c15056ced3da16f59a49129ccbd174f50))
* **front:** offer the spread mode's scopes in the demo, as the font size's ([b4da63b](https://github.com/mbret/prose-reader/commit/b4da63bf49009529b3723d4127ff9d46f86123df))
* **react-reader:** manage the spread mode through props, as the font size ([80f3b02](https://github.com/mbret/prose-reader/commit/80f3b027133dfbb7999d323dc0a44f638f1c08dd))

### Bug Fixes

* **gestures:** release the navigation however a pan that moved the page ends ([e05f5b8](https://github.com/mbret/prose-reader/commit/e05f5b8210090224d2906f4420e13918e0db6fab))
* **navigation:** find the page holding text at the left edge of its document ([e4d68fc](https://github.com/mbret/prose-reader/commit/e4d68fc11ab812cd383eaffd244dc23afd5573ca))
* **navigation:** place a node that isn't rendered where the content after it is ([6d5cbd5](https://github.com/mbret/prose-reader/commit/6d5cbd5f66a3d050421298ba34a46d48a7bc2dda))
* **navigation:** release the lock of a pan stopped while it takes it ([1ce57d0](https://github.com/mbret/prose-reader/commit/1ce57d05bf343be3e857453b3abe2bb266a2acda))
* **react-reader:** keep the app's setting value over the one the reader holds when met ([d747b4e](https://github.com/mbret/prose-reader/commit/d747b4e56c7bcb19e9ba68c4fa6dc84bf54d24ff))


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


## [17.0.4](https://github.com/mbret/prose-reader/compare/v17.0.3...v17.0.4) (2026-09-26)

**Note:** Version bump only for package @prose-reader/root





## [17.0.3](https://github.com/mbret/prose-reader/compare/v17.0.2...v17.0.3) (2026-09-26)

**Note:** Version bump only for package @prose-reader/root





## [17.0.2](https://github.com/mbret/prose-reader/compare/v17.0.1...v17.0.2) (2026-09-26)

**Note:** Version bump only for package @prose-reader/root





## [17.0.1](https://github.com/mbret/prose-reader/compare/v17.0.0...v17.0.1) (2026-09-26)


### Bug Fixes

* **cfi:** read a text assertion spanning lines ([0823177](https://github.com/mbret/prose-reader/commit/08231777bb2db2b36c80895d1b40da86118a87d4))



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



## [16.0.1](https://github.com/mbret/prose-reader/compare/v16.0.0...v16.0.1) (2026-09-26)


### Bug Fixes

* **enhancer-audio:** select the track a book opens on ([5dba3ae](https://github.com/mbret/prose-reader/commit/5dba3aec588a512925d02533694c0623131538fb))



## [16.0.0](https://github.com/mbret/prose-reader/compare/v15.0.1...v16.0.0) (2026-09-26)


### ⚠ BREAKING CHANGES

* **navigation:** reader.navigation.readingPosition$ emits
{ cfi, percentageEstimateOfBook } instead of the cfi, and the
readingPosition of @prose-reader/react-native's ReaderState follows it.

### Features

* **navigation:** report how far into the book the reading position is ([bd3971f](https://github.com/mbret/prose-reader/commit/bd3971fa3bf1730bad14c6d7fcbc38afcbe64bed))


### Bug Fixes

* **core:** keep progression estimates within the book whatever the weights ([fca46fa](https://github.com/mbret/prose-reader/commit/fca46fa5fa85b4abc2b32b0d69b5307e82b5d057))
* **enhancer-audio:** fail a refused play instead of waiting for canplay ([96f2dc0](https://github.com/mbret/prose-reader/commit/96f2dc07e5584bed4f6676b1dfe8d76f87ceef88))
* **metadata-fetcher-api:** serve the playground from a checkout under a dot-directory ([d55e3e8](https://github.com/mbret/prose-reader/commit/d55e3e878b0a4982b0765fa2c2ca4197ce03e91c))
* **navigation:** take a target's progression from the page holding it ([e3b5681](https://github.com/mbret/prose-reader/commit/e3b5681e09b4d5e70b5e90a1b753818fbb4a01c7))



## [15.0.1](https://github.com/mbret/prose-reader/compare/v15.0.0...v15.0.1) (2026-09-26)

**Note:** Version bump only for package @prose-reader/root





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
* **enhancer-pdf,enhancer-audio:** constrain options only to what they read ([8b7bcc0](https://github.com/mbret/prose-reader/commit/8b7bcc085eb5000060d0cc3f46afa77a76de37b1))



## [14.1.0](https://github.com/mbret/prose-reader/compare/v14.0.0...v14.1.0) (2026-09-25)


### Features

* **enhancer-koreader:** navigate to xpointers, and report the reading position as one ([aea1d36](https://github.com/mbret/prose-reader/commit/aea1d3680f6159eaa737d14b411509e2dbe9718c))


### Bug Fixes

* **enhancer-koreader:** follow the target option, and pin the reopen report ([dd67cd6](https://github.com/mbret/prose-reader/commit/dd67cd654029fe894b05cbdcec8c26b7a8193133))
* **enhancer-koreader:** require the rxjs it is written against ([2458bc0](https://github.com/mbret/prose-reader/commit/2458bc0cc8e52e733d3d15cff8b1f968dce901d4))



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

**Note:** Version bump only for package @prose-reader/root





## [13.0.3](https://github.com/mbret/prose-reader/compare/v13.0.2...v13.0.3) (2026-09-25)


### Bug Fixes

* **demo:** declare haruko-comic.zip right to left ([1f6b4e2](https://github.com/mbret/prose-reader/commit/1f6b4e2f66a340ed59377abf9c8054c78346b758))
* **demo:** declare sample.cbz left to right ([c24b6f7](https://github.com/mbret/prose-reader/commit/c24b6f7543395af8a9bc2270400b9c5c2b80bc84)), closes [#449](https://github.com/mbret/prose-reader/issues/449)
* **demo:** label sous-le-vent as French and the webtoons as reflowable ([bff329e](https://github.com/mbret/prose-reader/commit/bff329e3e0504bd912a9ca744b4c4461e6fd29f2))



## [13.0.2](https://github.com/mbret/prose-reader/compare/v13.0.1...v13.0.2) (2026-09-25)


### Bug Fixes

* **gestures:** make the drag listener the only thing stopping the browser's own drag ([a9e23d7](https://github.com/mbret/prose-reader/commit/a9e23d756c671bee2ea7fa08c2f296bb47485928))
* **gestures:** stop the browser's own drag inside the book, so a moving press still pans or taps ([80fb239](https://github.com/mbret/prose-reader/commit/80fb239da1dd577a47c462018ad97447824bd390))



## [13.0.1](https://github.com/mbret/prose-reader/compare/v13.0.0...v13.0.1) (2026-09-25)

**Note:** Version bump only for package @prose-reader/root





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
* **gestures:** require gesturx 1.11.1, where only the primary button starts a gesture ([#439](https://github.com/mbret/prose-reader/issues/439)) ([a162710](https://github.com/mbret/prose-reader/commit/a162710837ae9d6882489d1d65852605319cc8c3))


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

### Features

* **metadata-fetcher-api:** cap concurrent lookups, leave rate limiting to the deployment ([#425](https://github.com/mbret/prose-reader/issues/425)) ([a0d78ea](https://github.com/mbret/prose-reader/commit/a0d78ea7200ee66cf08b65e1d2f5e9ae412ea255))


### Bug Fixes

* **layout:** decide spread mode in the viewport's layout, so a resize that switches it lays out once ([#398](https://github.com/mbret/prose-reader/issues/398)) ([260c332](https://github.com/mbret/prose-reader/commit/260c33205f9ef066515b8044856bd88bf325bcff))



## [9.0.0](https://github.com/mbret/prose-reader/compare/v8.0.1...v9.0.0) (2026-09-24)


### ⚠ BREAKING CHANGES

* **react-native:** `bridgeReader`'s `createReader` factory receives
`{ manifest, cfi }` instead of the manifest, and `load` from
`useCreateReader` takes `{ manifest, cfi? }` instead of the manifest.
* **react-native:** `pagination`, `context` and `readingPosition` in the bridge
state are `null`, not `undefined`, until the reader of the book last loaded
reports them. The web side reports through `report(load, state)` instead of
`setPagination` and `setContext`.

### Features

* **react-native:** relay the reading position to native, and let load reopen at one ([#422](https://github.com/mbret/prose-reader/issues/422)) ([13fb0f9](https://github.com/mbret/prose-reader/commit/13fb0f90c63af9121cbcb2b7ce49fece9de6bd28)), closes [#415](https://github.com/mbret/prose-reader/issues/415)



## [8.0.1](https://github.com/mbret/prose-reader/compare/v8.0.0...v8.0.1) (2026-09-24)

**Note:** Version bump only for package @prose-reader/root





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

**Note:** Version bump only for package @prose-reader/root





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

### Bug Fixes

* **react-native:** release replaced readers and order expo archives, with real tests ([#394](https://github.com/mbret/prose-reader/issues/394)) ([fcff364](https://github.com/mbret/prose-reader/commit/fcff3641b9950e1d275623be7ea4288c48d29a4d))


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


### ⚠ BREAKING CHANGES

* **react-native:** @prose-reader/react-native requires Expo SDK 57; its
expo-file-system peer is ^57.0.0.

### Features

* **react-native:** settle the library and its demo on expo sdk 57 ([#386](https://github.com/mbret/prose-reader/issues/386)) ([fa9448f](https://github.com/mbret/prose-reader/commit/fa9448f511a7b9cf855016e14884854ebf5108d9))



## [4.0.2](https://github.com/mbret/prose-reader/compare/v4.0.1...v4.0.2) (2026-09-23)

**Note:** Version bump only for package @prose-reader/root





## [4.0.1](https://github.com/mbret/prose-reader/compare/v4.0.0...v4.0.1) (2026-09-23)

**Note:** Version bump only for package @prose-reader/root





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


### Bug Fixes

* **demo:** make the react native demo bundle again ([#375](https://github.com/mbret/prose-reader/issues/375)) ([6fa2cad](https://github.com/mbret/prose-reader/commit/6fa2cad2826e6529dc5bdf484269b44f5f37e85c))



## [2.0.2](https://github.com/mbret/prose-reader/compare/v2.0.1...v2.0.2) (2026-09-22)


### Bug Fixes

* **release:** give lerna the edges its graph is missing ([#372](https://github.com/mbret/prose-reader/issues/372)) ([d8323ff](https://github.com/mbret/prose-reader/commit/d8323ffebbdd710c88bb2950b7a9358da3a34d64))



## [2.0.1](https://github.com/mbret/prose-reader/compare/v2.0.0...v2.0.1) (2026-09-22)


### Bug Fixes

* **build:** annotate the exported types declaration emit cannot infer, and reattach the apps to the workspace ([#371](https://github.com/mbret/prose-reader/issues/371)) ([6091f84](https://github.com/mbret/prose-reader/commit/6091f84d77e267cd07afef0d37257f24c20f0758))



## [2.0.0](https://github.com/mbret/prose-reader/compare/v1.374.2...v2.0.0) (2026-09-22)


### ⚠ BREAKING CHANGES

* **deps:** consumers reaching these packages through `require()`
now need Node >=22.12, where `require(esm)` landed unflagged. `import`
is unaffected on any Node that runs them, as is any bundler build.
Documented on the streamer's Node page.

### Features

* **deps:** upgrade xmldoc to 3.x ([#370](https://github.com/mbret/prose-reader/issues/370)) ([1d06cbe](https://github.com/mbret/prose-reader/commit/1d06cbe375e1a16f087e9a00d96a9767adec3e8d))


### Bug Fixes

* **release:** recognise the `!` breaking marker ([#368](https://github.com/mbret/prose-reader/issues/368)) ([bc95a4a](https://github.com/mbret/prose-reader/commit/bc95a4a6bcef8bd23df1a5c98bda4508d0bca961)), closes [#342](https://github.com/mbret/prose-reader/issues/342) [#356](https://github.com/mbret/prose-reader/issues/356)



## [1.374.2](https://github.com/mbret/prose-reader/compare/v1.374.1...v1.374.2) (2026-09-21)

**Note:** Version bump only for package @prose-reader/root





## [1.374.1](https://github.com/mbret/prose-reader/compare/v1.374.0...v1.374.1) (2026-09-21)

**Note:** Version bump only for package @prose-reader/root
