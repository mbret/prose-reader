# prose-reader-tests

The browser suite. Everything here runs in real browsers through Playwright,
which makes it the only place that can verify layout-dependent behaviour:
reflowable pagination, cfi resolution to what is visible, restoration after a
resize, scrolling. The root `AGENTS.md` says when a change belongs here and how
to install the browsers; this file says how the suite is built.

## Layout

Each scenario is a folder under `tests/` with three files: an `index.html`, an
`index.tsx` that creates a reader from a fixture and exposes it as
`window.reader`, and a `*.spec.ts`. A spec drives the page through the URL
(`?cfi=`), the keyboard, or the reader, which `getReader(page)` from
`tests/utils/reader.ts` hands it typed, and reads state back the same way.
Fixtures live in `public/epubs`: reflowable and pre-paginated epubs, comics,
PDFs and MOBI books. A fixture a script builds is rebuilt with that script, not
edited: the scripts are in `tools/`, and those of the KOReader page fixtures in
`packages/koreader/tools/`. A MOBI book is a copy of a fixture of
`packages/mobi-to-epub`, whose `src/fixtures/README.md` says how to rebuild
it. Shared helpers live in `tests/utils`; add to them rather than copying a
wait or a locator into a second spec.

## Uncaught errors

A spec imports `test` from `tests/utils/test.ts`, not from `@playwright/test`:
the linter refuses the other one. That `test` fails a test whose page had an
uncaught error or an unhandled promise rejection, whatever the test asserts.
An app would get the same error, so fix what throws, not the spec.

A test that expects an error takes the `uncaughtPageErrors` fixture, asserts
the error, and removes it from that list. `tests/utils/test.spec.ts` does so
on every project, which proves that the errors of a page and of its frames
reach the list.

## Loading the book

A scenario opens a fixture with `openFixtureBook` (`tests/fixtureBook.ts`) and
passes what it returns to the reader. The book reaches the reader one of two
ways, and apps use both:

- over http: the test app's server streams it on the page's origin, as an
  app's service worker or server does (`server/serveBooks.ts`), and the
  reader loads each document straight from its url. The server lets the page
  cache each file, as an app's server can, so the frames of a book fetch a
  stylesheet or a font once;
- from blobs: the page streams it itself and hands the reader each resource as
  a `Response`, as the getting-started guide does, and the reader loads each
  document from a blob and resolves its assets itself.

The reader has to render and behave the same either way, so every spec runs
both ways, and no spec asks which. The way belongs to the Playwright project
(`playwright.config.ts`): `chromium` loads over http and `chromium-blob` from
blobs, and so on for Firefox and WebKit. The mobile profiles load over http
only, which keeps CI's run time in check. A project hands its way to its pages
in `localStorage` (`tests/utils/resourceLoading.ts`), and
`tests/fixtureBook.spec.ts` proves each project's documents come in that way.
Run a spec both ways on Chromium with `--project='chromium*'`. A scenario opened
by hand loads over http.

A scenario that needs a fixture to differ in one way, such as with its images
lazy, opens a book the server rewrites from it (`REWRITTEN_BOOKS` in
`server/serveBooks.ts`) and serves beside the fixtures. Rewriting the book in
the page would only reach the reader loading from blobs.

## Waiting

A timer is a guess about how fast a machine is. A wrong guess fails on a slower
runner, or passes before the thing it was waiting for has happened, and either
way the failure points at the wrong place. Wait on something the reader says
instead: a readiness attribute on an element, a state the reader exposes, an
event it emits. Tie the wait to the action it follows, so it cannot be
satisfied by a state that was already there. When the action changes what is
on screen, polling for the new result does that on its own: the state before
the action cannot match it. Wait on the reader when the result looks the same
before and after, as a position restored after a resize does. If the signal a
spec needs does not exist, do not sleep past the gap. Build it in the shared
helpers from what the reader already exposes, or prove the property in the unit
layer instead.
Adding a signal to the reader is a change to the library like any other, and
the root `AGENTS.md`, *Nothing in the library exists only for a test*, says
when that is acceptable.

An input whose timing is part of what it does, such as a quick flick or a
short press, is played with the page's clock held: `holdPageClockDuring` in
`tests/utils/clock.ts`. A busy runner puts more time between two input
commands than the spec asked for, and the recognizers read that time from the
page's clock. Held, the clock moves only when the spec moves it. Move it only
once the page has taken the input before: a browser hands a touch move to the
page at its next frame, after the command that sent it returns.
`playTouchGesture` plays every touch gesture that way.

## The W3C EPUB tests

`epubConformance/` runs the [EPUB tests of the W3C](https://github.com/w3c/epub-tests)
in react-reader, apart from the rest of the suite. Each test is a book that says
on its pages what a reader has to show.

- `results.ts` is the table of the results. Each test passes, fails or does not
  apply, with the reason. The docs show the table on their page *EPUB
  conformance*, so write a reason for a person who builds an app with prose.
- `checks/` holds one check per test that applies. It judges the opened book as
  a person who follows the W3C's instructions does.
- `w3cBooks.ts` holds the commit of the W3C's repository that the table is
  about. The first run downloads its books to `node_modules/.cache`.

```sh
pnpm --filter prose-reader-tests test:epub-conformance --project=chromium
```

`-g pkg-title-order` after it runs one test. A test book also opens by hand on
the dev server, once a run has downloaded it, at
`/epubConformance/index.html?book=w3c-pkg-title-order.epub`.

CI fails when a result differs from the table, in either direction. A change
that makes a test pass sets it to `"pass"` in the same pull request. Before you
set a new result, look at the book: the check may be what is wrong. A new check
is tried on a book that does not pass, to see it fail.

## Flaky tests

CI retries a failed test, so a test that fails once in a while leaves its job
green. The `find flaky browser tests` workflow, started by hand from the
Actions tab, runs the suite on CI's runner many times with no retry and lists
each test that failed. To show that the fix of a flaky spec holds, run it
there with `tests` set to that spec.

## Assertions

Assert on where content ended up, not on which element happens to contain it:
resolve a cfi and check its position, or check that an element is in the
viewport. A spec runs on five browser profiles with different fonts and page
counts, so assert the preconditions a scenario relies on — which item, which
page, that a cfi is not a root cfi — rather than assuming them, and a failure
then names the step that went wrong.

## Snapshots

A `*-snapshots` folder holds one image per browser profile, suffixed with the
platform it was rendered on; the committed ones are `-linux`, rendered on CI
in Playwright's Docker image. The projects of a profile compare against that
one image, since a book renders the same however it reaches the reader:
`chromium-blob` against `chromium`'s, and a blob render that differs from it
fails. An image compares only against the same browser build with the same
fonts, which is why the suite installs its own browsers rather than using
whatever a machine has. Another Linux machine, such as an agent's container,
has other fonts and can differ by a few pixels, so CI's image is the one that
renders the baselines.

On CI, a test whose baseline is missing fails, and no CI job rewrites one. To
add or change a baseline, take the `-actual` image from the
`playwright-report-<engine>-<shard>` artifact that CI uploads from the job
where the comparison failed, look at it, and commit it under the baseline's name. The
daily macOS run skips the comparisons.
