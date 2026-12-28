---
title: "Getting started with React Reader"
description: "Install @prose-reader/react-reader, render ReactReaderProvider with your reader and ReactReader as its view, persist the font size, spread mode and theme, and add enhancers to turn on more menus."
sidebar:
  label: "Getting Started"
---

## Installation

<!-- npm-readme: @prose-reader/react-reader install -->
```bash
npm install @prose-reader/react-reader @prose-reader/core @prose-reader/shared \
  @prose-reader/cbz @prose-reader/enhancer-annotations @prose-reader/enhancer-audio \
  @prose-reader/enhancer-gallery @prose-reader/enhancer-gestures \
  @prose-reader/enhancer-narration @prose-reader/enhancer-refit \
  @prose-reader/enhancer-search \
  @chakra-ui/react @emotion/react rc-slider react-icons reactjrx@7 rxjs screenfull
```

This package only uses peerDependencies, all of them required, so don't hesitate to use the library for the rest of your app. `react` and `react-dom` (19) are your app's own. react-reader needs reactjrx 7.

[https://github.com/mbret/reactjrx](https://github.com/mbret/reactjrx) is specifically very useful if you use `rxjs`.

react-reader needs a reader created with the [Gestures](/enhancers/gestures) enhancer: its quick menu, bookmarks and zoom are driven by `reader.gestures`.

<!-- npm-readme: @prose-reader/react-reader usage -->
```typescript
import { createReader } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"

export const createAppReader = gesturesEnhancer(createReader)
```

`ReactReaderProvider` holds the reader and renders nothing itself. `ReactReader` is the view: the element the book shows in, and react-reader's menus. Render both inside your `ChakraProvider`, since react-reader reads your Chakra theme:

<!-- npm-readme: @prose-reader/react-reader usage -->
```tsx
import type { Manifest } from "@prose-reader/core"
import { ReactReader, ReactReaderProvider } from "@prose-reader/react-reader"
import { useMemo } from "react"
// Don't forget to import the package css
import "@prose-reader/react-reader/index.css"

const MyAppReader = ({ manifest }: { manifest: Manifest | undefined }) => {
  const createReader = useMemo(
    () => manifest && (() => createAppReader({ manifest })),
    [manifest],
  )

  return (
    <ReactReaderProvider createReader={createReader}>
      <ReactReader />
    </ReactReaderProvider>
  )
}
```

`ReactReaderProvider` creates the reader with `createReader` once `ReactReader` mounts, writes the [settings](#settings) it manages into it, and mounts it in the element of `ReactReader`. It destroys the reader when it unmounts, or when `createReader` changes.

- Memoize `createReader`: a new function creates a new reader, so an inline one creates a reader on every render.
- Return a new reader on each call: the provider calls it again for the next `ReactReader`.
- Pass `undefined` until you can create the reader, while the manifest loads for example.

Children of `ReactReader` render after the element the book shows in. To show one over the book, such as a loading screen, position it absolutely.

## Lifecycle

- Render `ReactReaderProvider` above anything that hides the view, such as an `<Activity>` or a tab, and `ReactReader` inside it. Hiding `ReactReader` keeps the reader, since its element stays in the document, and the settings your app changes meanwhile reach the reader. While hidden, the reader keeps its page, and holds its layouts and navigations until it is shown again: [My reader is hidden in a tab or an Activity](/get-started/troubleshooting-faq#my-reader-is-hidden-in-a-tab-or-an-activity). Hiding the provider destroys the reader, and showing it again creates a new one.
- When `ReactReader` unmounts, the provider destroys the reader, also when an `<Activity>` hides it first. The next `ReactReader` gets a new reader in its own element, since a reader cannot move to another element.
- Render one `ReactReader` under a provider. A second one throws.

## Using the reader

`useReader()` gives the reader to any component under `ReactReaderProvider`, such as the children of `ReactReader`, after the provider mounts it. It is `undefined` before that, and after the provider destroys it. Outside a provider, it throws:

```tsx
import { useReader } from "@prose-reader/react-reader"

const PageNumber = () => {
  const reader = useReader()
  // ...
}
```

By default, `useReader()` types the reader with the gestures enhancer only. Declare the type of the reader `createReader` returns, once in your app. `useReader()` then returns that type, with the APIs of your enhancers, and `createReader` must return it:

```typescript
import type { createAppReader } from "./createAppReader"

declare module "@prose-reader/react-reader" {
  interface Register {
    reader: ReturnType<typeof createAppReader>
  }
}
```

If your app creates readers with different enhancers, declare the type that they all share. In this example, the reader of a preview has no annotations:

```typescript
export const createPreviewReader = searchEnhancer(gesturesEnhancer(createReader))
export const createBookReader = annotationsEnhancer(createPreviewReader)

declare module "@prose-reader/react-reader" {
  interface Register {
    reader: ReturnType<typeof createPreviewReader>
  }
}
```

`useReader()` then returns the shared type, without the APIs of the enhancers that only some of the readers have. Here, it has `reader.search` but not `reader.annotations`.

The declared reader needs the gestures enhancer. Without it, react-reader ignores the declaration: `useReader()` and `createReader` keep the default type. The package exports the type in use, declared or default, as `ReactReaderReader`.

## Settings

react-reader manages three of the reader's settings. The user changes each from one of its menus: the font scale from the Font size dialog, the spread mode from the Layout dialog, and the theme from the Theme dialog. The theme colors the book. react-reader's own interface follows your Chakra UI theme.

react-reader writes these settings into the reader. Keep them in your app: pass them to `ReactReaderProvider` as `settings`, in the shape `reader.settings` has, and merge what `onSettingsChange` reports into them:

```tsx
import {
  ReactReader,
  ReactReaderProvider,
  type ReactReaderSettings,
} from "@prose-reader/react-reader"

const [settings, setSettings] = useState<ReactReaderSettings>(savedSettings)

<ReactReaderProvider
  createReader={createReader}
  settings={settings}
  onSettingsChange={(changes) =>
    setSettings((old) => ({ ...old, ...changes }))
  }
>
  <ReactReader />
</ReactReaderProvider>
```

| Setting | Menu |
| --- | --- |
| `fontScale` | Font size |
| `spreadMode` | Layout |
| `theme` | Theme |

Each menu starts with a choice that leaves the setting without a value of its own: Default on the global tab, and Same as global on the tabs of the [scopes](#scopes). It names the value it stands for, such as Default (Bright). In the Font size dialog it is a checkbox: unchecking it keeps the font size shown as the tab's own, and reports it. A setting takes, in this order:

1. the value of the scope it takes its value from, when that is not the global scope: yours, or else react-reader's;
2. the global value: yours in `settings`, or else react-reader's;
3. your app's defaults, `defaultSettings`;
4. the reader's default, [`reader.settings.defaults`](/learn/settings#settingsdefaults).

`onSettingsChange(changes, from)` receives only the settings that changed. `from` is the scope the user chose the value for, or `"internal"` for a value set on the reader directly, with `reader.settings.update()`. A setting the user sets back to Default or Same as global is reported as `undefined`, so merging the changes leaves that scope without a value. Picking the value Default stands for is reported like any other pick: the user keeps it when the default changes.

A setting you give no value takes the one react-reader keeps while the provider is mounted: the one picked in a menu, or set on the reader directly. Every reader the provider creates afterwards gets it, except a value kept for the book scope. react-reader never reports `defaultSettings`, nor the value the reader was created with, which it writes over. A value set on the reader directly while you give one is reported, and the reader keeps it until the value the setting takes changes.

The provider writes these settings into the reader before it mounts the reader, so the first layout uses them. It then keeps the reader on them without creating a new reader.

The theme can follow your app's light or dark mode until the user picks one. Pass the theme for that mode in `defaultSettings`:

```tsx
const defaultSettings = useMemo(
  (): ReactReaderSettings => ({
    theme: colorMode === "dark" ? "night" : "bright",
  }),
  [colorMode],
)

<ReactReaderProvider
  createReader={createReader}
  settings={settings}
  defaultSettings={defaultSettings}
>
  <ReactReader />
</ReactReaderProvider>
```

In dark mode the Theme dialog shows Default (Night), checked until the user picks a theme. A picked theme stays when your app's mode changes, and picking Default again follows the mode.

The package exports the types of these props: `ReactReaderSettings` for the values, `ReactReaderSettingsScope` and `ReactReaderSettingsScopeReference` for the scopes below, and `ReactReaderProviderProps` and `ReactReaderProps` for every prop of `ReactReaderProvider` and `ReactReader`.

### Scopes

The menus can keep a value per scope: global, the book, or the screen (`mobile`, `tablet` or `desktop`). They show a tab per scope once you pass `settingsScopes` to the provider, and let the user pick the book's scope once you pass `onSettingsScopesChange`:

| Prop | What it is |
| --- | --- |
| `settings` | The global values. |
| `settingsByScope` | The values of the other scopes, by scope: `book`, `mobile`, `tablet` and `desktop`. |
| `settingsScopes` | For this book, the scope each setting takes its value from, such as `{ fontScale: "screen" }`. A setting it leaves out takes the global value. |
| `onSettingsScopesChange(changes)` | The scope the user picked for a setting, such as `{ fontScale: "screen" }`. Keep it and pass it back in `settingsScopes`. |

react-reader resolves the screen scope to `mobile`, `tablet` or `desktop` from the width of the window, at the `md` and `lg` breakpoints of your Chakra theme. A setting takes the value of its scope when that scope has one, and otherwise the one the global tab stands for. react-reader keeps a value picked for a scope while you give no value for that scope nor a global one: while the provider is mounted, and the book's until the provider destroys the reader. `from` is the scope of the tab the value was chosen in, as its screen for the screen scope: merge `changes` into `settings` for `"global"`, and into `settingsByScope[from]` for the other scopes.

## Quick menu

A tap on the page opens or closes the quick menu, and `quickMenuOpen` with `onQuickMenuOpenChange` let your app control it. Its top bar has a Back and a More button, which call `onItemClick` with `back` and `more` for your app to handle, and a fullscreen button where the browser supports it.

The bottom bar fits a phone 320 pixels wide:

- Where the reader is: the chapter title, a scrubber through the chapter with buttons to the previous and next chapter, and the pages the view shows with the progress in the book, such as `Page 2 of 14 in chapter · 12% of book`. A book without chapters, such as a comic, counts its pages in the whole book.
- The tools used while reading: Table of contents, Search, Font size, Theme and Read aloud.
- A More tools menu with the others: Bookmarks, Annotations, Layout, Zoom in, Show thumbnails, Gallery, Viewport fit and Help.

A tool that needs an enhancer shows only when the reader has it: see [Toggling features](#toggling-features). `onItemClick` also receives the item of the tool picked, such as `toc` or `bookmarks`. Font size, Read aloud, Zoom in, Show thumbnails and Viewport fit report none.

## Page header and footer

In paginated mode, react-reader writes a line in the top and bottom margins of each page of reflowable text, as a printed book does. A page needs top and bottom margins, the `pageMarginTop` and `pageMarginBottom` settings, of 32 pixels or more to hold them, past the part of each margin under a notch or the system bars:

- A single page shows the chapter title above the text. Below the text, it shows the pages left in the chapter and the progress in the book, such as `3 pages left in chapter · 12% of book`.
- A spread shows the book title above its first page in reading order, and the chapter title above the second. The pages left in the chapter go below the first page, and the progress below the second.
- The first page of a chapter has no header, since the chapter opens with its own title.

The lines take the text color of the theme, and hide while the quick menu is open. While no page of the view has them, such as in scrollable mode or with smaller margins, react-reader shows the progress in a corner instead. Two props of `ReactReader` turn each off:

| Prop | What it turns off |
| --- | --- |
| `enablePageHeaderAndFooter={false}` | The header and footer. The progress then shows in the corner. |
| `enableFloatingProgress={false}` | The progress in the corner. |

The margins are core's settings: see [Page margins](/learn/style-and-css#page-margins).

## Notch and system bars

On a phone, react-reader keeps the quick menu, the floating time and progress, and the dialogs clear of the notch, the system bars and the rounded corners. Their backgrounds still reach the edges of the screen. It reads where these are from the [safe area insets](https://developer.mozilla.org/docs/Web/CSS/env#safe-area-inset-top), which a browser reports only to a page that draws under them. An app that fills the screen, such as an installed web app, opts in with `viewport-fit=cover`:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
```

The insets are those of the screen, so `ReactReader` should fill it. The pages of the book follow them too: the core reader grows their [page margins](/learn/style-and-css#page-margins) by the insets, and the page header and footer sit in the rest of the margins.

## Toggling features

With the gestures enhancer alone, react-reader offers what the core reader supports. If you want to unlock more features you can enhance your reader with automatically supported enhancers.

For example adding the enhancer [Search](/enhancers/search) will unlock this menu:

<figure><img src="/images/react-reader-search-menu.webp" alt="The search button, highlighted in the menu of React Reader" width="193" height="82"></figure>

```typescript
import { createReader } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { searchEnhancer } from "@prose-reader/enhancer-search"

export const createAppReader = searchEnhancer(gesturesEnhancer(createReader))
```

Each reader shows the features of its own enhancers, whatever type you [declare](#using-the-reader).

:::caution
We are detecting certain markers in the enhancers to verify whether they exist and are valid. This is assuming you don't fiddle with them. The general rule of enhancers is to allow augmentation but not alteration.
:::

### Search

See [Search](/enhancers/search) to install enhancer

### Bookmarks

See [Annotations](/enhancers/annotations) to install enhancer

* Bookmarking a page is done by tapping the top right corner of the page. A second tap there removes every bookmark of the page, with their notes.
* The Bookmarks tab of the Annotations dialog lists the page bookmarks, and the Annotations tab lists the highlights. See [Annotations](/learn/annotations#avoid-user-confusion-or-frustration).
* `onAnnotationCreate` receives the bookmark: a `NewAnnotation` with only a `cfi`.

### Annotations

See [Annotations](/enhancers/annotations) to install enhancer

* Pass your annotations to `ReactReaderProvider` as `annotations`. Add the one that `onAnnotationCreate` reports, with an `id` of your own. Merge what `onAnnotationUpdate` reports into the annotation with that `id`. Remove the annotation whose `id` `onAnnotationDelete` reports from your latest list, as `setAnnotations((previous) => previous.filter((annotation) => annotation.id !== id))` does: a tap that removes several bookmarks reports them one by one, before your app renders again.
* `onAnnotationCreate` receives a `NewAnnotation`: an annotation without an `id`. Give it an `id` of your own, then store it as it is. For a highlight, it has a `cfi`, a `highlightedText`, a `highlightColor` and `notes`. See [The text of a highlight](/enhancers/annotations#the-text-of-a-highlight).
* The Annotations tab of the Annotations dialog shows the `highlightedText` of each highlight. For a highlight without one, it shows the text at its CFI once the document of its chapter is loaded and the CFI resolves in it. When that text is empty, as for a highlight of an image, the row shows the page of the highlight.
* A row whose annotation has a CFI that names no spine item of the book, such as a CFI that cannot be read or one of a chapter the book does not have, says that it is not found in this book. The row is disabled, as the reader ignores a navigation there. An annotation whose CFI cannot be read is listed in the Annotations tab.
* Each row of the Annotations dialog has a menu with Delete, which calls `onAnnotationDelete` with the `id` of its annotation. Without `onAnnotationDelete`, the rows have no menu.

### Audio / Audiobooks { #audio-audiobooks }

See [Audio](/enhancers/audio) to install enhancer

### Read aloud

<figure><img src="/images/react-reader-read-aloud.webp" alt="The controls of the narration in the quick menu of React Reader, while a book is read aloud: a pause button, the text Reading aloud, and a stop button" width="400" height="52"></figure>

See [Narration](/enhancers/narration) to install enhancer

* The bottom bar of the quick menu has a Read aloud button. It shows and hides the controls of the narration: play and pause, stop, and a text that says what the narration is doing. The button is disabled for a book with [nothing to narrate](/enhancers/narration#hasnothingtonarrate), such as a comic.
* A narration goes on when its controls are hidden. The Read aloud button then has a mark.
* The reader turns the page with the narration, and leaves a user who goes to another page where they are: see [The reader follows the narration](/enhancers/narration#the-reader-follows-the-narration).

### Gallery

<div class="figures"><figure><img src="/images/react-reader-gallery-ipad-pro.webp" alt="The gallery of React Reader on a tablet, with thumbnails of the pages of an EPUB" width="188" height="251"></figure> <figure><img src="/images/react-reader-gallery-iphone-se.webp" alt="The gallery of React Reader on a phone, with thumbnails of the pages of a manga" width="188" height="334"></figure></div>

See [Gallery](/enhancers/gallery) to install enhancer

### Refit

See [Refit](/enhancers/refit) to install enhancer

### CBZ & comics archives { #cbz-and-comics-archives }

See [CBZ & comics archives](/enhancers/cbz-and-comics-archives) to install enhancer

* When the current page is half of a split panorama and rotating the device would display the full spread, the reader shows a rotation hint.

