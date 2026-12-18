---
title: "Streamer in your web app"
description: "Run a Streamer in your page and pass its getResource to the reader, with no server or service worker. The streamer enhancer does it when you create the reader."
sidebar:
  label: "Web (dom)"
---

A `Streamer` can run in the page that shows the reader. The page holds the
book's file, and the reader gets each resource from the streamer through
`getResource`, with no server and no service worker.

For an EPUB, a CBZ, a zip of images or a text file, the
[streamer enhancer](/enhancers/streamer) sets this up when you create the
reader. [Getting started](/get-started/getting-started#under-the-hood) shows
the same streamer written by hand. Write it yourself when you need more, such
as [hooks](/learn/streamer/hooks) or another format.

The streamer closes the archive once the reader has not used it for
`cleanArchiveAfter`, 5 minutes by default, and calls `getArchive` again when
the reader needs it. So `getArchive` creates the archive from the file that
the page holds, each time it is called. A
[service worker](/learn/streamer/service-worker) serves the book off the
page's main thread instead.
