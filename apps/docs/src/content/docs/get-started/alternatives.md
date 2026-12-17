---
title: "prose vs epub.js, foliate-js, Readium and Colibrio"
description: "Compare prose with epub.js, foliate-js, Readium and Colibrio, the other ebook reader libraries for the browser: formats, license, status and trade-offs."
sidebar:
  label: "Alternatives"
---

This page compares prose with the other libraries that render ebooks in a browser. For each one, it lists what it does better or worse than prose, not everything it can do. The facts come from each project's README, website and npm releases, as of December 2026.

:::note
If you are a library author who wants to be showcased here, please [contact us](/get-started/contact-community-links)
:::

## At a glance

| Library | License | Formats | Status |
| --- | --- | --- | --- |
| prose | MIT | EPUB 3, comics (CBZ, CBR), PDF, plain text, audiobooks, and [your own](/learn/renderers) | Active |
| [epub.js](#epubjs) | BSD-2-Clause | EPUB | Last stable release, 0.3.93, in February 2022 |
| [foliate-js](#foliate-js) | MIT | EPUB, MOBI, KF8 (AZW3), FB2, CBZ, PDF (experimental) | No release yet, and the API can change at any time |
| [Readium Web](#readium-web) | BSD-3-Clause | EPUB, audiobooks | Active |
| [Colibrio](#colibrio) | Commercial | EPUB 3, PDF, audiobooks | Available on request |

What prose offers:

- One engine for [EPUB, comics, PDF, plain text and audiobooks](/learn/contents-supports), read [page by page or scrolled](/learn/page-turn-mode).
- No server needed: the [streamer](/learn/streamer) serves a book from a service worker in the browser, from your Node server, or from a React Native app.
- Packages for [React](/react-reader/introduction) and [React Native](/react-native/introduction).
- [Enhancers](/learn/enhancers) for annotations, search, gestures, [read aloud](/enhancers/narration) and [KOReader progress sync](/enhancers/koreader).

## epub.js

[epub.js](https://github.com/futurepress/epub.js/) is the most downloaded of these libraries on npm, with about 690,000 downloads a month.

**Pros**

- Widely used, so you find many examples and answers about it.

**Cons**

- Unmaintained: its last stable release, 0.3.93, came out in February 2022, and the 0.5 alpha releases stopped in September 2023.
- EPUB only: no comics, PDF or audiobooks.

## foliate-js

[foliate-js](https://github.com/johnfactotum/foliate-js) is the library behind the Foliate desktop reader.

**Pros**

- More ebook formats: MOBI, KF8 (AZW3) and FB2, in addition to EPUB and CBZ.
- Easy setup: native ES modules, with no build step and no hard dependencies.

**Cons**

- Not stable: there is no release yet, its README says the API can change at any time, and it recommends adding the library as a git submodule.
- PDF support is experimental, and the README calls search extremely slow.
- No support for EPUBs that run scripts.
- Read aloud gives you SSML, and you bring your own speech engine.

## Readium Web

[Readium Web](https://readium.org/web/) is the web toolkit of the Readium Foundation. Its engine is the TypeScript [ts-toolkit](https://github.com/readium/ts-toolkit), on npm as `@readium/navigator`, and [Thorium Web](https://github.com/edrlab/thorium-web) is a reader built on it with Next.js.

**Pros**

- Backed by a foundation, with sibling toolkits for Android and iOS apps.
- Thorium Web is a complete reader that you can start from.

**Cons**

- The engine reads a Readium Web Publication Manifest, not a book file. Readium makes that manifest from an EPUB with its Go toolkit, which runs on a server and streams the book's resources.
- EPUB and audiobooks only for now: Readium lists PDF and comics as plans.

## Colibrio

[Colibrio](https://colibrio.com/) is a commercial reading system SDK for the web, with native kits in Kotlin and Swift. Storytel and BookBeat use it.

**Pros**

- Native development kits for Android and iOS.

**Cons**

- Paid
- Non standard rendering (fragmented pages)
- No vertical writing
- Size (several MB)

## Which one to choose

- **prose** to read EPUB, comics and PDF with one engine, entirely in the browser if you want, under the MIT license.
- **foliate-js** to read Kindle formats (MOBI, AZW3) or FB2, if an unstable API is acceptable.
- **Readium Web** if your apps already use Readium's Android or iOS toolkits, and you can run its Go server.
- **Colibrio** for a commercial SDK with native kits for Android and iOS.
- **epub.js** only for a project that already uses it.
