# prose-reader-front

The prose website, made of six pages:

- `/`, from `index.html`: the landing page.
- `/features`, from `features.html`: every feature of prose, grouped, each
  with a link to its guide in the docs.
- `/alternatives`, from `alternatives.html`: how prose compares with the
  other ebook reader libraries for the browser.
- `/demo`, from `demo.html`: the demo's page. Its shelves show sample books
  with their covers, each opening in the demo's reader. Its test bench opens a
  book from the visitor's device, lists the ones opened before, and lists the
  test cases: more books and reading modes that exercise the engine. A book
  dropped anywhere on the page opens too. Every "Try the demo" link of the
  website points to it.
- `/demo/reader/<book>`, from `demo/reader.html`: the official demo, a reader
  made with React that showcases the capabilities of the engine and its
  enhancers. The last segment of the path is the book's url, in base64. It
  doubles as an integration example, see [the demo docs](../docs/src/content/docs/get-started/demo-and-showcase.md).
  Every path under `/demo/reader` serves this page: `vercel.json` routes it in
  production, and a middleware in `vite.config.ts` in development and preview.
- `404.html`: the page production answers, with a 404 status, for any other
  path. It wears the landing page's header, footer and theme, and is
  `noindex`. Development and preview answer those paths with an empty 404, and
  serve this page at `/404`.

No page but the reader loads the reader's code, so visiting them does not
download the reading engine. Each page keeps its code in its own folder,
`src/landing`, `src/features`, `src/alternatives`, `src/demoPage`, `src/demo`
(the reader) and `src/notFound`. Every page but the reader shares the landing
page's header, footer and theme, from `src/landing`.
`src/demoPage/demoReader.ts` builds the reader's address for a book.

Each page has one URL: `vercel.json` redirects `www.prose-reader.com` to
`prose-reader.com`, and its `cleanUrls` redirects `/index.html`,
`/features.html`, `/alternatives.html` and `/demo.html` to `/`, `/features`,
`/alternatives` and `/demo`. `demo.prose-reader.com`, where the demo used
to live, redirects each of its paths to its place under `/demo`.

The demo's Chakra UI snippets live in `src/demo/components/ui`. The Chakra CLI
writes to `src/components/ui` unless told otherwise, so add one with:

```bash
npx @chakra-ui/cli snippet add <name> --outdir src/demo/components/ui
```

## Development

The packages must be built (or watched) first, from the repository root:

```bash
pnpm install
pnpm run build:lib   # or `pnpm run start:lib` to watch them
pnpm run start:front
```

The app is then served on http://localhost:9000, the demo's page on
http://localhost:9000/demo.

## Service worker

The demo streams its books through a service worker (`src/demo/serviceWorker`),
registered at the root scope so that its `/streamer` routes stay reachable from
the reader's pages. It is only registered once the user opens a book.

The page streams the book itself, without the service worker, for a PDF, in a
browser without service workers, and when the reader's url has a
`client-streaming` parameter. While the reader waits for the service worker,
its loading screen has a button that adds that parameter. For a book other than a PDF, the
reader then gets each resource through its `getResource` option, and loads each
html document from a blob url. A script, a `<source>`, a `srcset` or a
stylesheet's background image in such a document does not load.

Firefox does not support module service workers in development. To work on it
with Firefox, build the app and copy the generated `service-worker.js` into
`public/`, or add `?client-streaming` to the reader's url.

## Viewport

The app ships a single, zoomable viewport. The demo deliberately does not lock
browser zoom the way it did as a standalone app: the engine owns touch over the
book content itself, and the host-side gap that motivated the lock is tracked in
https://github.com/mbret/prose-reader/issues/357.

## Work on your own book

Visit http://localhost:9000/demo and open your own book with "Open your own
book", or drop it on the page. The demo keeps it in the browser's storage, and
lists it under "Your books".

## Sample books

The sample books are in `public/epubs`. `.gitignore` names the ones checked in,
so a book copied there for a test stays out of the repository. The demo page's
shelves (`src/demoPage/bookShelf/shelfBooks.ts`) present most of them with
their covers, which `src/demoPage/bookShelf/covers` holds as WebP files 400
pixels wide, taken from each book. Its test cases
(`src/demoPage/testBench/testCases.ts`) list the books and reading modes the
shelves leave out.

## Screenshots

Every screenshot of the demo on the website comes from one Playwright run,
which opens the demo's books in Chromium and saves each screen it shows as
WebP, in `src/screenshots`. Capture them again after a change to the demo, to
`@prose-reader/react-reader`, or to a book the scenes open:

```bash
pnpm run build:lib
pnpm run screenshots
```

The first run needs Playwright's Chromium:

```bash
pnpm --filter prose-reader-front exec playwright install chromium
```

`screenshots/scenes.spec.ts` holds two tables:

- **The scenes:** each opens a book from the demo's page and shows one screen,
  and is named after what that screen shows, such as `manga-spread` or
  `search`.
- **The targets:** each sets a viewport and the widths to save, and lists the
  scenes it captures. `desktop` captures at 1024 × 640 and saves each scene
  1600 and 800 pixels wide, for a `srcset`. `phone` captures at 390 × 780 and
  saves each scene 520 pixels wide. `phone` is a narrow desktop window, not
  an emulated phone: it has no touch and no mobile user agent. A target saves
  a scene as
  `<scene>-<width>.webp` in its own folder, and the run fails if that folder
  holds another image.

Each scene waits for the reader to settle: its pages are laid out, their
documents have faded in, and their images and fonts are loaded. The run builds
the app and serves it with `vite preview`, because the development server adds
react-scan's overlay to the demo.

On the same machine, a run gives the same images as the run before. Fonts
differ from one machine to the next, so commit the images that CI renders: in
GitHub, open **Actions**, select **screenshots**, then **Run workflow**, and
download the `website-screenshots` artifact. A pull request that changes the
capture runs the workflow too.

## Search engines and link previews

The pages render in the browser, so each page's `<head>` carries what crawlers
and link previews read:

- `index.html`: the title, description, canonical URL, Open Graph and Twitter
  card tags, and structured data naming the site and the project.
- `features.html`, `alternatives.html` and `demo.html`: the title,
  description, canonical URL, Open Graph and Twitter card tags of each page.
- `demo/reader.html`: the link preview of the demo, and `noindex`, so the
  books the reader opens stay out of search results.

`public/social-card.jpg` is the link preview image, rendered from
`assets/brand/social-card.html`. `public/sitemap.xml` lists the pages to index,
and `public/robots.txt` points to it.
