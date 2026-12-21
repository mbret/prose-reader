# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [53.0.0](https://github.com/mbret/prose-reader/compare/v52.0.0...v53.0.0) (2026-12-21)

### ⚠ BREAKING CHANGES

* **mobi-to-epub:** `MobiEpub.paths` is replaced by `MobiEpub.files`. Read
  the paths with `book.files.map(({ path }) => path)`.

### Features

* **mobi-to-epub:** convert a MOBI 7 book to the files of an EPUB ([e2cb62d](https://github.com/mbret/prose-reader/commit/e2cb62dfd58e0b45f82465323277de0b90749890))
* **mobi-to-epub:** convert the documents of KF8 (AZW3) books ([d1f1254](https://github.com/mbret/prose-reader/commit/d1f1254fa7030d27d9410748f42a89bcbbac98de))
* **mobi-to-epub:** convert the images and fonts of KF8 books ([ddf44bf](https://github.com/mbret/prose-reader/commit/ddf44bf9bb0f08ae1760ebb188c0b3c7d1bf34ab))
* **mobi-to-epub:** declare Calibre fixed-layout KF8 books pre-paginated ([dc41cc5](https://github.com/mbret/prose-reader/commit/dc41cc50294d7909911e9e6ce033f5e6a6aa5a95))
* **mobi-to-epub:** declare fixed-layout KF8 books pre-paginated ([d8c1395](https://github.com/mbret/prose-reader/commit/d8c1395620b399ff25041a0f07ad7333fecfb52f))
* **mobi-to-epub:** estimate the size of each chapter ([bb1f339](https://github.com/mbret/prose-reader/commit/bb1f339f9e19ca3c3ff0b8b2d38e92b08f5952f0))
* **mobi-to-epub:** put the SVG images of KF8 books inside their documents ([f53ba0c](https://github.com/mbret/prose-reader/commit/f53ba0c383493a4cf899f48a37d6cd994d7c9f4a))
* **mobi-to-epub:** read the records, headers and indexes of a .mobi file ([9bbfffc](https://github.com/mbret/prose-reader/commit/9bbfffc201cd6a04186caf05e41bcd28e3b66092))

### Bug Fixes

* **mobi-to-epub:** read links, images and the guide in any case ([0268703](https://github.com/mbret/prose-reader/commit/0268703232b81b0cc873a5148618b1b4958710e4))
* **mobi-to-epub:** read only ASCII whitespace as whitespace in Kindle markup ([f94d396](https://github.com/mbret/prose-reader/commit/f94d396aed6ea5cd4efb4145e8c6d9677d9ac0f9))
* **mobi-to-epub:** reject a file that is not a MOBI book as not-mobi ([87a1943](https://github.com/mbret/prose-reader/commit/87a1943e1b10f287cd2d83cff4c3bab5cce37c0e))
