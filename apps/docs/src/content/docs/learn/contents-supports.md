---
title: "Supported formats"
description: "The book formats prose reads: EPUB, comics, plain text, Kindle MOBI, PDF and audiobooks, with the package or guide that handles each one."
---

## ✅ Epub { #epub }

The [Streamer](/learn/streamer) exposes a few methods to help integrate it.

[EPUB conformance](/learn/epub-conformance) lists the parts of EPUB that do not work yet, from the test books of the W3C.

## ✅ Comics { #comics }

The [Streamer](/learn/streamer) exposes a few methods to help integrate it.

## ✅ Text { #text }

The [Streamer](/learn/streamer) exposes a few methods to help integrate it.

## ✅ Kindle MOBI { #mobi }

Open a `.mobi` book with [`createArchiveFromMobi`](/archive-reader#from-a-kindle-mobi-book): prose reads it as the EPUB that [`@prose-reader/mobi-to-epub`](/mobi-to-epub) converts it to. KF8 (AZW3) and MOBI 7 books are supported. A file that holds both editions opens from its KF8 edition, or from its MOBI 7 edition when the KF8 edition cannot be read. A book with DRM is refused.

## ✅ PDF { #pdf }

Visit the [PDF](/learn/pdf) section

## ✅ Audiobooks { #audiobooks }

Visit the [Audio](/enhancers/audio) section
