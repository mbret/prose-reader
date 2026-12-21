---
title: "Viewport"
description: "How the viewport frames what the reader shows: resizing it, choosing when two pages share it with spreadMode, and the absolute and relative viewports."
---

The viewport is the visible reading area. It is not to be confused with pagination and navigation.

## Purpose of a viewport

The purpose of the viewport is to allow more flexibility in how and what are visible to the user while maintaining stable calculations internally. The pagination and navigation are two of the hardest things to get right in a reader and they need to have stable measures to do so. An extra layer as such allows decoupling the "view" from the "rendering".

For example, zooming out (thumbnails) or in is much easier when manipulating the viewport since you don't mess up with documents or the layout itself. You can imagine the viewport as a virtual layer that can be transformed without affecting the behavior of the engine.

The viewport can be for example wrapped within a scroll navigator and thus take the scrollbar width into account. As a result the entire reader will be updated accordingly to follow the new viewport.

:::note
To have a functioning and predictable reading system you obviously have to put limitations on what the developer can do. This additional layer between the reader container and the spine element gives an extra freedom.
:::

## Recommendations and precautions

To avoid conflict between features and undesired behaviors here is a list of recommendations when manipulating or using the viewport:

* Avoid setting style directly on the element. You may inadvertently revert the change of another feature. Prefer using css classes for example and take advantage of inheritance.
* Avoid negative margins
* Avoid mutating the viewport at different places, try to keep a single place of responsibility (or enhancer) to set your viewport.
* Remember to `layout()` if you change the viewport style.

## Adjusting size, margin, etc

A relatively simple manipulation of the viewport can be to change its size and margin. For example to make more items visible when scrolling. [Refit](/enhancers/refit) enhancer is a good example taking advantage of the viewport resizing.

<div class="figures"><figure><img src="/images/viewport-fit-76.webp" alt="The demo's viewport fit setting at a maximum width of 76%, with the comic narrowed behind it" width="188" height="334"></figure> <figure><img src="/images/viewport-fit-32.webp" alt="The same setting at 32%, with the comic narrower still" width="188" height="334"></figure></div>

## Spread mode

A spread shows two pages side by side. The `spreadMode` setting says when you want one:

* `auto` (the default): from the viewport's size and the book's `rendition:spread`. In landscape (wider than tall), pages pair into spreads unless the book asks for `none` or `portrait`. In portrait, pages pair only when the book asks for `portrait`.
* `always`: in every orientation.
* `never`: one page at a time.

The setting only decides within what the book allows. A book whose `rendition:spread` is `none` is never shown in a spread, since the EPUB specification forbids it, and neither is a book whose `rendition:flow` is `scrolled-continuous`. In [scrollable mode](/learn/page-turn-mode#scrollable-mode), only a book whose documents are all pre-paginated, such as a comic, shows spreads.

```typescript
const reader = createReader({ spreadMode: "never" })

reader.load({ manifest })

reader.settings.update({ spreadMode: "always" }) // lays the book out again
```

Each layout of the reader resolves the setting for the size of the viewport it measures, so what the reader shows only changes during a layout. The setting reads back as you gave it. What the reader actually shows is in the inputs of the last layout:

```typescript
reader.settings.values.spreadMode // "auto", "always" or "never", as you set it
reader.book.spine.layoutInputs.isSpread // true while two pages share the viewport

reader.book.spine.pages.watch("layoutInputs").subscribe(({ isSpread }) => {
  // emits the current inputs, then those of the pages of each layout
})
```

To know what a viewport of another size would show, for example after the device rotates, ask the spine. It applies the rule every layout applies, for the book and the current setting:

```typescript
const { viewportSize } = reader.book.spine.layoutInputs
const rotatedWouldSpread = reader.book.spine.wouldSpreadAt({
  width: viewportSize.height,
  height: viewportSize.width,
})
```

Whether the book can be shown in a spread at all is in [`reader.book`](/learn/book). When it can't, the setting changes nothing for it, so a settings screen can disable its spread choice:

```typescript
reader.book.isSpreadAllowed // false for a `none` spread or a `scrolled-continuous` flow
```

## Absolute vs Relative viewport

The absolute viewport is the size of the viewport that the last layout measured, [`reader.book.spine.layoutInputs.viewportSize`](/core-api/spine#layoutinputs). Pagination and navigation compute with it. The relative viewport, [`reader.viewport.relativeViewport`](/core-api/viewport#relativeviewport), is the viewing area after transformations are applied.

<div class="figures"><figure><img src="/images/viewport-relative.webp" alt="A manga page at half its size, with the next page beside it" width="188" height="334"><figcaption>Relative viewport (scale: 0.5)</figcaption></figure> <figure><img src="/images/viewport-absolute.webp" alt="The same manga page filling the screen" width="188" height="334"><figcaption>Absolute viewport</figcaption></figure></div>

:::note
Some calculations will always use the absolute viewport (eg: navigation) to keep consistency and correct results while other behaviors might take advantage of the relative viewport. For example, prose will always load documents that are visible on the relative viewport, which [`reader.viewport.getVisibleSlice()`](/core-api/viewport#getvisibleslice) places in the book.
:::



