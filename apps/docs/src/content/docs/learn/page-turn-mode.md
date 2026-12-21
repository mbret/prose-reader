---
title: "Page Turn Mode"
description: "Choose between paginated reading with page turns and continuous vertical scrolling, for text books, webtoons, comics and PDF, and set the direction and animation of a turn."
---

## Two modes

`pageTurnMode` decides how the user moves through a book:

- `controlled`, the default: the reader shows one page, or one spread, at a time, and moves to another when the user turns the page.
- `scrollable`: the reader stacks the book from top to bottom in an area that scrolls, and the user scrolls through it. A chapter of text is one continuous column, as tall as its text.

Set it when you create the reader, or change it at any time. A change lays the book out again and keeps the page the reader is on: the [reading position](/learn/navigation#reading-position) does not move.

```typescript
import { createReader } from "@prose-reader/core"

const reader = createReader({
  pageTurnMode: "scrollable",
})

reader.load({ manifest })

reader.settings.update({ pageTurnMode: "controlled" })
```

Three more settings shape a page turn, and scrollable mode overrides all three:

| Setting | Default | In scrollable mode |
| --- | --- | --- |
| `pageTurnDirection` | `horizontal` | always `vertical` |
| `pageTurnAnimation` | `slide` | always `none` |
| `pageTurnAnimationDuration` | `undefined`, which means 300 ms | 0 |

## Controlled mode

The reader moves the book itself, a page or a spread at a time. A pan follows the finger and snaps to a page when the user lets go, see [Pans and locks](/learn/navigation#pans-and-locks).

The page turns:

- on `reader.navigation.turnLeft()`, `turnRight()`, `turnTop()` and `turnBottom()`, see [Spatial navigation](/learn/navigation#spatial-navigation);
- on the arrow keys of the page turn direction, see [Keyboard](/learn/accessibility#keyboard);
- on a tap in the margins, a swipe or a pan, with the [Gestures](/enhancers/gestures) enhancer.

### Direction

`pageTurnDirection` sets the axis pages turn along:

- `horizontal`, the default: the pages sit side by side and turn left and right, with ArrowLeft and ArrowRight.
- `vertical`: the spine items are stacked from top to bottom and turn up and down, with ArrowUp and ArrowDown. `turnRight()` goes down like `turnBottom()`, and `turnLeft()` goes up like `turnTop()`.

### Animation

`pageTurnAnimation` animates a turn:

- `slide`, the default: the book slides to the new page.
- `fade`: the book fades out, moves, and fades back in.
- `none`: the new page shows at once.

The animation lasts `pageTurnAnimationDuration` milliseconds. A navigation you ask for animates unless you turn it off for that navigation, as `goToCfi(cfi, { animate: false })` does. [`goToUrl()`](/core-api/navigation#gotourl) never animates, and neither does a click on a link in the book, which goes through it. Nor do the reader's own moves: opening the book, and returning to the reading position after a layout. The snap that ends a pan always slides, for `snapAnimationDuration` milliseconds.

A book written vertically cannot slide. When `pageTurnAnimation` is `slide`, its pages turn without animation, and `fade` still works. If its first pages still slide, see [Troubleshooting](/get-started/troubleshooting-faq#i-have-a-vertical-reading-book-but-the-first-page-is-using-slide-turn).

## Scrollable mode

The reader stacks the spine items from top to bottom in an element that scrolls vertically. The user scrolls through the book rather than turning its pages.

- Navigations jump to their target, without animation, and do not snap to a page. A place inside a document, such as a saved position, the target of a link or a search result, goes to the top of the viewport, below the top margin of the document. Near the end of the book, it goes as far up as the book scrolls. `turnRight()` and `turnBottom()` scroll down by the height of the viewport, `turnLeft()` and `turnTop()` scroll up.
- The reader leaves the arrow keys alone. The [Gestures](/enhancers/gestures) enhancer turns its pan and swipe navigation off, and a tap in the margins does not turn the page.
- The reader follows the user's scrolling: at each move, it navigates to where the book is. A navigation that starts from where the reader is, such as `turnBottom()` or `goToNextSpineItem()`, then starts from where the scroll has taken the book, also while the scroll goes on. The reader does not follow its own scrolls: going to a navigation's target, or the browser adjusting the scroll as a layout moves the spine items.
- The [reading position](/learn/navigation#reading-position) is the line at the top of the viewport, below the top margin of the document, or the point of an image there. It moves once the scrolling is over. The reader holds a [lock](/learn/navigation#pans-and-locks) while the user scrolls, and records where the user is half a second after the scrolling stops. A scroll still in progress when the page turn mode changes is recorded at once, where it has taken the user. A navigation that the scroll did not make ends the scroll, for example when the user follows a link, opens a bookmark or turns the page. The reader goes to the target of that navigation, and does not record where the scroll was.
- A layout that moves the spine items keeps the book on the place it showed, also while the user scrolls: the reader scrolls by as much as that place moved, as soon as the spine items are laid out. A layout that moves the text inside a document, for another font size or width, brings the reader back to the reading position.
- Spine items load while the user scrolls, so the ones further down are ready when the scroll comes to them. One above what the user reads is laid out once the scrolling is over, because it moves what is below it.
- The pages of a spine item go down it, each as tall as the viewport. A spine item taller than the viewport, such as a chapter of a novel or of a webtoon, has a page for each viewport of its height, and [pagination](/learn/pagination) reports the one the user scrolled to. Its last page ends with the spine item, so it overlaps the page before it when the spine item is not a whole number of viewports tall.

The [Refit](/enhancers/refit) enhancer narrows the viewport in this mode only, and [Zoom](/learn/zoom) behaves differently in it.

### Text in scrollable mode

A reflowable document, such as a chapter of a novel, is one column of text as wide as the viewport. The next document starts where it ends.

- The [page margins](/learn/style-and-css#page-margins) on the left and right run along the whole column. The top margin is before the start of the document, and the bottom margin after its end.
- A book with a reflowable document shows no [spread](/learn/viewport#spread-mode) while it scrolls.
- A document written vertically keeps its pages, one below the other. So does a document with a viewport of its own, which the reader scales to a page.

## Books that always scroll

A book whose `rendition:flow` is `scrolled-continuous`, such as a webtoon, is shown in scrollable mode whatever `pageTurnMode` says. The book is never shown in a spread, see [Spread mode](/learn/viewport#spread-mode).

## Reading what the reader uses

The settings keep the values you gave. The reader uses their computed counterparts, see [Settings](/learn/settings):

```typescript
const { computedPageTurnMode, computedPageTurnDirection } =
  reader.settings.values

reader.settings
  .watch(["computedPageTurnMode"])
  .subscribe(({ computedPageTurnMode }) => {
    // "controlled" or "scrollable", for the current book
  })
```

For a settings screen, `reader.features` lists the values the current book supports. The [demo](/get-started/demo-and-showcase) disables its choices from it.

```typescript
const {
  supportedPageTurnMode,
  supportedPageTurnDirection,
  supportedPageTurnAnimation,
} = reader.features.value

reader.features
  .watch("supportedPageTurnMode")
  .subscribe((supportedPageTurnMode) => {
    // ["controlled", "scrollable"], or ["scrollable"] for a book that always scrolls
  })
```

- `supportedPageTurnMode` is `["scrollable"]` for a `scrolled-continuous` book.
- `supportedPageTurnDirection` is `["vertical"]` in scrollable mode, and `["horizontal"]` for a book whose manifest declares it reflowable.
- `supportedPageTurnAnimation` is `["none"]` in scrollable mode, and has no `slide` for a book written vertically.
