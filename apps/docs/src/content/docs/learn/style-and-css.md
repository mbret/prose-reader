---
title: "Style & CSS"
description: "Style a prose reader: its theme, its page margins and the safe area of a phone, the stable data attributes, rules scoped to one reader instance, and injecting an enhancer's styles with injectScopedCSS."
---

## Theme

The `theme` setting sets the reader's colors, `bright` by default. Like the reader's other [settings](/learn/settings), you give it to `createReader`, change it with `reader.settings.update()`, and read it from `reader.settings.values`, or follow it with `reader.settings.watch(["theme"])`.

```typescript
const reader = createReader({ theme: "night" })

reader.load({ manifest })

reader.settings.update({ theme: "sepia" })
```

| Theme | Background | Text |
| --- | --- | --- |
| `bright` | `white` | the book's |
| `sepia` | `#eaddc7` | `black` |
| `night` | `#191717` | `#f1ebeb` |
| `publisher` | the book's, on a `white` reader | the book's |

The background also fills the reader's container wherever the pages do not cover it, and the placeholder page shown while an item loads. The placeholder's text is `rgb(202, 202, 202)`, or `#939393` with `sepia`. Reflowable documents take the theme's background. The elements in their body take its text color, unless the book's own styles set a more specific one. Pre-paginated documents, such as comic pages and PDF pages, keep their own colors: the theme's background shows around them, and through any part of a page that paints no background.

`getThemeBackgroundColor()` gives the background the reader paints with a theme. Use it to match your interface to the reader as the theme changes:

```typescript
import { getThemeBackgroundColor } from "@prose-reader/core"
import { map } from "rxjs"

reader.settings
  .watch(["theme"])
  .pipe(map(({ theme }) => getThemeBackgroundColor(theme)))
  .subscribe((background) => {
    toolbar.style.backgroundColor = background
  })
```

The reader's container also holds that background in the `--prose-reader-theme-background-color` CSS variable, exported as `CSS_VAR_THEME_BACKGROUND_COLOR`, and the placeholder's text color in `--prose-reader-theme-placeholder-color`, exported as `CSS_VAR_THEME_PLACEHOLDER_COLOR`, for the styles of elements you place inside it.

`getThemeForegroundColor()` gives the text color of a theme: the one in the table for `sepia` and `night`, and `black` for `bright` and `publisher`, which keep the book's own. Use it for text you draw over the pages, such as a running head.

## Page margins

The `pageMarginTop`, `pageMarginRight`, `pageMarginBottom` and `pageMarginLeft` settings set the space between each edge of a page and its text, in pixels, `24` by default. They apply to reflowable documents. A pre-paginated document or an image fills its page. A change lays the book out again.

```typescript
reader.settings.update({ pageMarginTop: 48, pageMarginBottom: 32 })
```

Each side is the side of the page on screen, whatever the direction of the text: `pageMarginLeft` is on the left of a right-to-left page too. Every page of a document gets the same margins, both pages of a spread included. In [scrollable mode](/learn/page-turn-mode#text-in-scrollable-mode), the top margin is only before the start of a document, and the bottom margin only after its end. There is no shorthand setting. To give every side the same margin, set all four.

On a phone, the margins also keep the text clear of the notch, the system bars and the rounded corners: each margin grows by the safe area inset on its side. The `safeAreaInsets` setting says where the insets come from:

| Value | Insets |
| --- | --- |
| `"auto"`, the default | The [safe area insets](https://developer.mozilla.org/docs/Web/CSS/env#safe-area-inset-top) of the screen, where they cover the reader. A browser reports them only to a page with `viewport-fit=cover` in its viewport meta tag. |
| `{ top, right, bottom, left }` | The insets your app gives, in pixels. The reader reads nothing from the screen. |
| `false` | None. The margins stay at their settings. |

```typescript
reader.settings.update({ safeAreaInsets: { top: 32, right: 0, bottom: 16, left: 0 } })
```

With `"auto"`, the reader reads the insets each time it lays the book out, as it does when its element resizes, and when the phone turns from one landscape to the other. If your app moves the reader's element closer to an edge of the screen without a resize, call `reader.layout()`.

`reader.getPageMargins(spineItem)` gives the margins that the last layout of a spine item gave its pages, each grown by its inset, as `{ top, right, bottom, left }`, and `0` on every side when the item fills its pages. After a change of a margin setting, it keeps the margins that the text has until the layout for the change lays the item out. Its `safeAreaInsets` gives the part of each margin under the insets. Use them to fit an interface in the margins, such as a running head above the text, and read them again on `reader.layout$`:

```typescript
const spineItem = reader.book.spineItemsManager.get(0)

reader.layout$.subscribe(() => {
  if (!spineItem) return

  const { top, safeAreaInsets } = reader.getPageMargins(spineItem)

  header.style.top = `${safeAreaInsets.top}px`
  header.style.height = `${top - safeAreaInsets.top}px`
})
```

In a hook of a layout, such as `item.onBeforeLayout`, the item still has the margins of its last layout. Give the hook's `layoutInputs` to get the margins of the layout that runs:

```typescript
reader.hookManager.register("item.onBeforeLayout", ({ spineItem, layoutInputs }) => {
  const margins = reader.getPageMargins(spineItem, layoutInputs)
})
```

## Stable constants

For convenience with CSS, prose reader defines some constants that will **NEVER** change. This allows you to create stable stylesheets when needed.

* `data-prose-reader-container` data attributes placed on each reader container. Note that without the ID, it targets all reader containers.
* `data-prose-reader-viewport` data attributes placed on the viewport element.

## Reader instance & Considerations { #reader-instance-and-considerations }

When you want to add or override some styles, be careful whether you want to target all readers or the specific one the enhancer is attached to. All data-attributes used have an ID attached to it. You need to target the specific ID together with the data attribute if you want to apply your style to a specific reader instance.

You can retrieve the reader id with `reader.id`.

You will not be able to use this statically inside .css files since it is not possible to use variables in selectors. Check the next sections to see the strategies on how to add your styles.

## Adding / Overriding styles strategies { #adding-overriding-styles-strategies }

### Global vs Per Instance

If you are adding style for your plugin or enhancer, you may want to be careful when targeting the reader elements. In order for your style to be scoped to a specific reader instance, you need to consider using either:

* Reader ID: The ID is unique per instance
* Enhancer own scope: Alternatively you can use your own enhancer scope to put your CSS under

Always consider the fact that an enhancer is attached to a specific reader instance and therefore should not have its style leak outside.

### Static CSS files

Just like regular css files, you can include your stylesheet in your document. You can then use prose reader constants when needed. The only drawback is that you cannot target a specific reader instance since you cannot use the ID in the selectors.

If you are making an enhancer, you can add a specific attribute to the reader instance and use it as static selector as well.

This way you can also export some static css assets from your package.

Whenever you target `[data-my-enhancer]` in your css files, you can be sure they will be applied to only the readers with your enhancer plugged in.

```typescript
// Inside your enhancer
const reader = next(options)

reader.context
  .watch(`rootElement`)
  .pipe(
    // the container is only known once the reader is mounted
    filter(isDefined),
    switchMap(
      (container) =>
        new Observable(() => {
          container.setAttribute("data-my-enhancer", "true")

          // the container outlives the reader, so remove what you set on it
          return () => container.removeAttribute("data-my-enhancer")
        }),
    ),
    takeUntil(reader.$.destroy$),
  )
  .subscribe()
```

:::caution
If your CSS is small and you want to make it convenient for the user of your enhancer, consider the javascript approach instead.
:::

### Javascript

#### Targeting Reader selectors

Using javascript to add your style is the only way you can target a reader instance style specifically. When you make an enhancer, you should make sure to target the reader instance you are attached to and avoid injecting your style for all readers on the page.

The reader instance exposes a convenient method to inject your CSS in a safe way.

```typescript
// `\${id}` is escaped: `injectScopedCSS` replaces it, not JavaScript.
const style = `
[data-prose-reader-container="\${id}"] {
  background-color: red;
}
`

// or even better
// import style from "./style.css?inline"

const removeStyle = reader.utils.injectScopedCSS("my-super-enhancer", style)

// Later, when reader instance is destroyed
removeStyle()
```

This adds a `<style>` element like this one to the document:

```html
<style id="my-super-enhancer-eb75a4ed-6be2-487b-81b3-d8c22bd8668f">
  [data-prose-reader-container="eb75a4ed-6be2-487b-81b3-d8c22bd8668f"] {
    background-color: red;
  }
</style>
```

There are several things happening:

* Your style has a unique name based on your scope and the reader instance. This avoid clashing between `<style>` elements
* Your style is targeting a specific reader instance ID so your style will only apply to the reader it's being injected into

`${id}` is a placeholder that `injectScopedCSS` replaces with the reader id, everywhere it appears. The style goes into the reader's document: the one you passed as `ownerDocument` to `createReader`, or the global `document`. Keep the value quoted: the id is a UUID, and one that starts with a digit is not a valid unquoted attribute value.

:::caution
You may have noticed the drawback here, the style content is actually part of your javascript file. It adds up to the bundle size. This is not a problem if your style is not huge but you may consider other approaches if your enhancer adds a ton of style.
:::
