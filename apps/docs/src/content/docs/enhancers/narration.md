---
title: "Narration enhancer"
description: "Read a book aloud with @prose-reader/enhancer-narration: one player, with play, pause and the unit being heard, for every source that can narrate a book."
sidebar:
  label: "Narration"
---

This enhancer reads a book aloud. It is one player for everything that can narrate a book: a voice that speaks the text, the recorded narration an EPUB ships, or a source of your own. The enhancer decides what is heard and when. A **source** gives it the pieces of the book it can make heard, and their sound.

## Getting Started

```bash
npm install @prose-reader/enhancer-narration @prose-reader/core rxjs
```

Both are peer dependencies: the enhancer runs against the reader your app
creates, so it shares that reader's copies rather than bringing its own. It
needs the `@prose-reader/core` it was released with, or a later one of the same
major. Its `rxjs` range is `^7.5.5`, the same as core's.

Connect the enhancer to your reader, with the sources it may use:

```typescript
import { createReader } from "@prose-reader/core"
import {
  browserVoices,
  narrationEnhancer,
  speech,
} from "@prose-reader/enhancer-narration"

const createAppReader = narrationEnhancer(createReader)

const reader = createAppReader({
  manifest,
  narration: {
    // Speaks the text of the book with the voices of the browser.
    sources: [speech({ engine: browserVoices() })],
  },
})

// From a click or a tap: some browsers let a page make sound only from one.
playButton.addEventListener("click", () => {
  reader.narration.play()
})
```

`sources` is required, and its order is a priority. For each spine item, the narration comes from the first source that has something for it. A source is one of the [sources of the package](#sources), or [one you write](#writing-a-source).

`highlightColor` is optional. It is the color of [the active unit on the page](#the-active-unit-on-the-page).

## How It Works

The narration goes through the book one spine item at a time. A source cuts a spine item into **units**. A unit is a piece of the book that the source can make heard, such as a sentence, and it has a cfi.

1. `play()` starts on the first visible page, with the unit that the page starts in.
2. The enhancer asks its sources, in order, what they can narrate of the spine item of that page.
3. The first source that has units plays them, and reports each unit when it is heard. The unit the narration is on is the **active unit**.
4. When that source has played its last unit, the narration continues with the next spine item. A spine item that no source has units for is skipped.
5. After the last spine item, the narration returns to `idle`, and its state says [how the playback ended](#state--state).

The reader [follows the narration](#the-reader-follows-the-narration) from page to page.

A command replaces what the previous one started. A source that answers after a `pause()` or a `stop()` changes nothing.

## API

The API is under the `narration` namespace. The package exports its types.

Code that receives a reader can check for `__PROSE_READER_ENHANCER_NARRATION`
to know whether it was created with this enhancer.

### `.play()`

Starts the narration, or resumes it from the active unit. It does nothing while the narration is `playing` or `loading`.

```typescript
reader.narration.play()
```

A first start begins at the start of the first visible page, as `playFromCfi()` does for a cfi:

* It begins with the unit that the page starts in. That unit can start on the page before: the narration leaves out no text of the page.
* When the page starts after the last unit of its spine item, the narration begins with the next spine item.
* While the reader moves or lays out, the pagination still names the page shown before. A first start waits for the pagination to settle, with the narration `loading`, and begins on the page the reader lands on.

Call `play()` and `playFromCfi()` from a click or a tap. Some browsers let a page make sound only from one, and the first sound of a narration can come later than the call. The enhancer tells its sources of the playback in the call itself, so that a source can [do there what the browser asks for](#writing-a-source).

### `.playFromCfi()`

Plays from a cfi, whatever the narration was doing. Use it to read aloud from a selection, or from a place the user points at.

```typescript
reader.narration.playFromCfi(cfi)
```

* The narration begins with the unit the cfi is in. A cfi between two units begins with the next unit.
* A cfi after the last unit of its spine item begins with the next spine item.
* The cfi can be a range: its start counts. The cfi of a unit plays that unit.
* A cfi that cannot be read, or that the reader finds no spine item for, does nothing.

### `.pause()`

Stops the sound and keeps the place of the narration. `play()` resumes from the active unit, from its start.

```typescript
reader.narration.pause()
```

### `.stop()`

Stops the sound and forgets the place of the narration, and how its latest playback ended. The next `play()` is a first start again.

```typescript
reader.narration.stop()
```

### `.state` / `.state$`

The state of the narration, read synchronously or as an RxJS observable.

```typescript
type NarrationState =
  | {
      status: "idle"
      activeUnit: undefined
      endOfPlayback: NarrationEndOfPlayback | undefined
    }
  | { status: "loading"; activeUnit: NarrationActiveUnit | undefined }
  | { status: "playing"; activeUnit: NarrationActiveUnit }
  | {
      status: "paused"
      activeUnit: NarrationActiveUnit | undefined
      hasError: boolean
    }

type NarrationActiveUnit = {
  cfi: string
  spineItemIndex: number
  unitIndex: number
}

type NarrationEndOfPlayback = "endOfBook" | "nothingToNarrate"
```

| Status | Meaning |
| --- | --- |
| `idle` | Nothing is narrated |
| `loading` | Playback is asked, and no unit is heard yet: a source prepares the spine item, or the sound of the active unit |
| `playing` | The active unit is heard |
| `paused` | The sound is stopped, and `play()` resumes from the active unit |

* **`activeUnit`**: the unit the narration is on. `cfi` is where it is in the book, `spineItemIndex` the spine item it belongs to, and `unitIndex` its index in the units of that spine item.
  * While `loading`, it is the unit that is about to be heard.
  * While `loading` or `paused`, it is `undefined` when the narration does not know the unit to start with yet: at a first start, between two spine items, and at a `playFromCfi()` of another spine item. After a pause, `play()` then starts where the narration was about to start.
* **`endOfPlayback`**: only an `idle` state has it. The state has none while a playback is under way or paused. It says how the narration ended, when it ended by itself: it went through the last spine item of the book.
  * `endOfBook`: the narration made at least one unit heard since it left `idle`. Its pauses and its `playFromCfi()` are part of it.
  * `nothingToNarrate`: the narration made no unit heard, as when no source has a unit from the place it started at to the end of the book. A comic ends this way.
  * `undefined`: before a first playback, and after `stop()`.
* **`hasError`**: only a `paused` state has it. It tells whether a source paused the narration by failing, see [Errors](#errors). `play()` tries again, and `stop()` forgets the error with the place of the narration.

A subscriber can send a command while it receives a state. The command applies at once, and the state it leads to is delivered after the current one, so every subscriber receives the states in the same order. Until then `reader.narration.state` is the state being delivered.

```typescript
reader.narration.state$.subscribe(({ status, activeUnit }) => {
  console.log(status, activeUnit?.cfi)
})
```

## The active unit on the page

The enhancer paints the active unit in the book: the sentence being read is marked on the page.

* The painted unit is the active unit. The first unit of a playback is painted from the moment its sound is asked for. Each unit after it is painted once it is heard, and it stays painted while the narration is paused. Nothing is painted while the narration is `idle`.
* The enhancer paints it with [`@prose-reader/highlight`](/highlight), which installs with the enhancer: one box over each line of the text of the unit, in a color that the text shows through. It works in every browser, and it does not change the document of the book.
* A unit is painted when its cfi is a range, and while the document of its spine item is loaded and laid out. It is painted again each time that document loads, and after each layout of its spine item. A unit whose cfi cannot be read is not painted, and its error is [reported](#errors).
* The highlight takes no pointer event. A tap goes through it: a link under it works, and a selection can start there.

The color is a yellow by default, `rgb(255 213 0)`. The highlight paints it [partly transparent](/highlight#painting-a-range). To change it, give the enhancer a `highlightColor`, as a CSS color:

```typescript
const reader = createAppReader({
  manifest,
  narration: {
    sources: [speech({ engine: browserVoices() })],
    highlightColor: "rebeccapurple",
  },
})
```

The enhancer reads `highlightColor` once, when it creates the reader. The color is the `background-color` of elements of your page, so it can be a custom property of your style sheet. With `highlightColor: "var(--narration-color)"`, the highlight follows the value of `--narration-color`, such as one per theme.

The element of the highlight has the `data-prose-reader-narration-active-unit` attribute. It is in the element of the spine item of the unit, over the document of the book and not in it: a style sheet of the page that holds the reader can select it. It covers the document, and its children are the boxes: to style the boxes, select `[data-prose-reader-narration-active-unit] > *`. A unit whose cfi is not a range has the element and no box. [Adding to a highlight](/highlight#adding-to-a-highlight) tells what its boxes are, and which of its style properties belong to the highlight.

## The reader follows the narration

The reader turns the page with the narration. When the narration reaches a unit that has no text on the pages the reader shows, the reader goes to the page that unit starts on.

* A unit with text on a shown page is shown. The reader turns the page when a unit starts on the next page, not in the middle of a sentence that runs over two pages. A reader that opens on the end of a sentence stays there when that sentence is read.
* **A reader that is asked to go elsewhere is left there**: a page turn of the user, a link, a `navigate()` of the app. The narration plays on.
* The reader follows again once it shows the active unit.
* Each `play()` and `playFromCfi()` that starts a playback brings the reader to the narration, also after it was taken elsewhere.
* A layout that moves the active unit to another page, such as a larger font, is not a request to go elsewhere: the reader is taken to that page.
* The reader does not move while the narration is `paused` or `idle`.
* A reader that is asked to go to a unit and then does not show it is not asked again: it is left where it is, until it shows the active unit or a playback starts.
* A reader whose container is hidden is not asked to move. If it still follows a narration that plays when it is shown again, it goes to the active unit.
* In [scrollable mode](/learn/page-turn-mode#scrollable-mode), a spine item is one page. The reader goes to the start of the spine item that the narration reaches, when it does not show that spine item yet, and does not scroll inside it.

## React Integration

[React Reader](/react-reader/getting-started#read-aloud) has a Read aloud button in the toolbar of its quick menu when the reader has this enhancer. The button shows play, pause and stop for the narration.

For controls of your own, a component under `ReactReaderProvider` gets the reader from `useReader()`. Once you [declare the type of your reader](/react-reader/getting-started#using-the-reader), `reader.narration` is typed:

```tsx
import { useReader } from "@prose-reader/react-reader"
import { useObserve } from "reactjrx"

const MyNarrationButton = () => {
  const reader = useReader()
  const { data: narrationState } = useObserve(
    () => reader?.narration.state$,
    [reader],
  )

  if (!reader || !narrationState) return null

  const isPlaybackUnderWay =
    narrationState.status === "playing" || narrationState.status === "loading"

  return (
    <button
      onClick={() => {
        if (isPlaybackUnderWay) {
          reader.narration.pause()
        } else {
          reader.narration.play()
        }
      }}
    >
      {isPlaybackUnderWay ? "Pause" : "Read aloud"}
    </button>
  )
}
```

## Sources

### `speech()`

Speaks the text of the book with a voice: text-to-speech. A unit is a sentence.

```typescript
import { browserVoices, speech } from "@prose-reader/enhancer-narration"

const source = speech({ engine: browserVoices() })
```

* **`engine`** makes a text heard: [`browserVoices()`](#browservoices), or [an engine you write](#writing-a-speech-engine). It is required.

What it narrates:

* It reads the document that the reader loads for a spine item: an HTML or XHTML document, or the text layer of a PDF page. It has nothing for a spine item with no document or no text, such as an image: the narration goes on with the next one.
  * It makes the reader load a spine item that is not loaded, and holds it until its document is there. The narration is `loading` meanwhile.
  * It does not load a spine item whose [renderer](/learn/renderers#writing-a-renderer) says that it has no text, with `mayContainText`: an image, except an SVG one, or an audio track. Play on a comic ends with nothing to narrate, and loads no page for it.
  * The reader loads a document only while its container has a size. Under `display: none`, the narration waits at the first spine item that is not loaded.
  * A document that fails to load pauses the narration: see [Errors](#errors).
  * It reads the tags and the attributes of the document, not its style sheets. Text that only a style hides is spoken, and an element that only a style displays as a block does not end a sentence.
* A sentence is cut with `Intl.Segmenter`, in the language of its block of text. It can go through inline elements, and it ends where a block element starts or ends: a paragraph, a heading, a list item, a table cell.
  * A sentence does not end after a title such as "Mr." or "Mme.", nor after an initial. The titles are those of English and of French.
  * An acronym at the end of a sentence, such as "U.S.", reads as an initial: that sentence and the next one are one unit.
* It leaves out what is not part of the text when read aloud:
  * the mark of a note and a page number of the print edition (`epub:type` `noteref` and `pagebreak`, or the `doc-noteref` and `doc-pagebreak` roles)
  * the reading of a ruby annotation (`rt`, `rp`), and formulas (`math`)
  * scripts, style sheets, form controls, and the text a media or an embedded element falls back to
  * elements with `hidden` or `aria-hidden="true"`, and a `dialog` that is not open
* The engine receives each sentence on one line, with its language: the closest `lang` or `xml:lang` attribute of the text the sentence starts in. The language is `undefined` when the document names none, and when that attribute is empty, which says that the language is unknown.

#### `browserVoices()`

A speech engine that speaks with the voices of the browser, through the Web Speech API. It needs no key. Most voices are those of the device. Chrome and Edge also list voices that a server makes: they need the network, and their `localService` is `false`.

* **`getVoice`** (option) picks the voice of a text among the voices of the browser. It is called for each text, so the voice can change while the narration plays. Without it, or when it gives `undefined`, the engine picks a voice of higher quality that the device has for the language of the text, such as a Premium voice of macOS. Where it knows none, the browser picks. `voices` can be empty for the first texts, until the browser has loaded its voices.
* **`includeRemoteVoices`** (option) lets the engine also pick a remote voice, such as an "Online (Natural)" voice of Edge. A remote voice needs the network, and its maker receives each text. It is `false` by default. It does not limit the browser: where the engine picks no voice, a browser can still use a remote one.
* **`.voices$`** emits the voices of the browser, and each change of them. A browser can load its voices after the page: the list is then empty at first.

A voice that the user picks:

```typescript
import { browserVoices } from "@prose-reader/enhancer-narration"

let pickedVoiceURI: string | undefined

const engine = browserVoices({
  getVoice: ({ voices }) =>
    voices.find(({ voiceURI }) => voiceURI === pickedVoiceURI),
})

engine.voices$.subscribe((voices) => {
  // Show the voices, and set `pickedVoiceURI` when the user picks one.
})
```

:::caution
The voices of a browser have limits that the engine cannot remove:

* A page has one speech synthesis. What stops the narration stops any other speech of the page.
* Some browsers have no speech synthesis, such as an Android WebView. The engine then fails each text, and the narration pauses with `hasError`. Check `"speechSynthesis" in window` before you offer read aloud, or give the source another engine.
* Some browsers speak only once the page asked to in a click or a tap. Call `play()` and `playFromCfi()` from one: the engine asks for an empty text in that call, which opens the speech of the page for the sentences to come. It does so at each playback until the browser has started a text.
* A text the browser never starts, or never ends, leaves the narration `loading` or `playing`. Chrome can stop a voice that a server makes after about 15 seconds without an event: prefer the voices whose `localService` is `true` in `getVoice`.
* Other code that calls `speechSynthesis.cancel()` stops the text being spoken, and the narration pauses with `hasError`.
* The voices, their languages and their quality depend on the device.
:::

#### Writing a speech engine

An engine is an object with one required method, `speak()`. The source calls it for one sentence at a time.

```typescript
type SpeechEngine = {
  speak: (params: {
    text: string
    language: string | undefined
  }) => Observable<SpeechEvent>
  onPlaybackRequest?: () => void
}

type SpeechEvent = { type: "start" }
```

* **`speak()`** emits `start` once the voice is **heard**, not when the sound is asked for or fetched. The sentence becomes the active unit then.
  * It completes once the text was spoken. The source then asks for the next sentence.
  * Unsubscribing stops the voice.
  * An error pauses the narration, see [Errors](#errors).
* **`onPlaybackRequest()`** is optional. The source calls it in the same call as the `play()` or the `playFromCfi()` of the narration, which an app makes from a click or a tap. The first text can come later. An engine does there what a browser allows only in the click itself, as `browserVoices()` does for the speech of the page. An error thrown in the call is reported, and the playback goes on.

An engine that plays the audio a voice service makes for a text:

```typescript
import type { SpeechEngine } from "@prose-reader/enhancer-narration"
import { Observable } from "rxjs"

export const voiceServiceEngine: SpeechEngine = {
  speak: ({ text, language }) =>
    new Observable((subscriber) => {
      const query = new URLSearchParams({ text, language: language ?? "" })
      // Your own endpoint, which answers with the audio of the text.
      const audio = new Audio(`/voice?${query}`)

      audio.onplaying = () => subscriber.next({ type: "start" })
      audio.onended = () => subscriber.complete()
      audio.onerror = () => subscriber.error(audio.error)
      audio.play().catch((error) => subscriber.error(error))

      return () => audio.pause()
    }),
}
```

## Writing a source

A source is an object with one required method, `getNarrationOfSpineItem()`. The enhancer calls it each time the narration reaches a spine item.

```typescript
type NarrationSource = {
  getNarrationOfSpineItem: (params: {
    reader: Reader
    spineItem: SpineItem
  }) => Observable<SpineItemNarration | undefined>
  onPlaybackRequest?: () => void
}

type SpineItemNarration = {
  units: readonly NarrationUnit[]
  play: (params: { startUnitIndex: number }) => Observable<NarrationProgress>
}

type NarrationUnit = {
  cfi: string
}

type NarrationProgress = {
  unitIndex: number
}
```

* **`getNarrationOfSpineItem()`** emits once. `undefined`, or a narration with no unit, means that the source has nothing for the spine item: the enhancer asks the next source.
* **`units`** are the units of the spine item, in reading order, which is the order of their cfis. The enhancer finds the unit at a place of the book by where each unit starts and ends.
  * `cfi` is a cfi of the book, as `reader.cfi` makes them: `reader.cfi.generateCfiFromRange(range, spineItem.item)` gives the cfi of a unit from the DOM range of its text.
  * Give the range of the text of the unit, from its first character to its last. Both ends have to be in a text node: an end on an element, as `range.selectNodeContents(element)` makes, is not ordered with the text inside that element.
  * A cfi that is not a range is a unit with no length: the narration starts with it only for a place at it or before it.
  * `cfi` can be a getter that works the cfi out when it is read. The enhancer reads the cfi of the units it needs, not of all of them: a spine item can have tens of thousands of units.
* The enhancer keeps the narration of a spine item while it is on that spine item. It calls `play()` again to resume after a pause, and for a `playFromCfi()` in that spine item.
* **`play()`** makes the units heard in order, from the one at `startUnitIndex` to the last one.
  * It emits the index of a unit when that unit starts to be **heard**, not when its sound is requested or fetched. The active unit follows what it emits. An index that `units` does not have is ignored.
  * It completes once the last unit was heard. The narration then continues with the next spine item.
  * Unsubscribing stops the sound. The enhancer unsubscribes on `pause()`, on `stop()`, and when the reader is destroyed.
* **`onPlaybackRequest()`** is optional. The enhancer calls it on every source at each `play()` and `playFromCfi()` that starts a playback, in the same call: once the sound of the playback it replaces is stopped, and before anything else. A `play()` that does nothing, because a playback is under way, calls none.
  * The narration can ask for its first sound later than the click: it waits for the pagination and for the units of the spine item. Do here what a browser allows only in the click itself. The speech source passes the call to its engine, and `browserVoices()` opens the speech of the page there.
  * An error thrown in the call is [reported](#errors), and the playback goes on. A promise that rejects is not caught.
  * Do not send a command of the narration from it.

A source that plays one audio clip for each unit:

```typescript
import type { NarrationSource } from "@prose-reader/enhancer-narration"
import { concatMap, from, map, Observable, of } from "rxjs"

const playClip = (url: string) =>
  new Observable<void>((subscriber) => {
    const audio = new Audio(url)

    audio.onplaying = () => subscriber.next()
    audio.onended = () => subscriber.complete()
    audio.onerror = () => subscriber.error(audio.error)
    audio.play().catch((error) => subscriber.error(error))

    return () => audio.pause()
  })

const clipsSource: NarrationSource = {
  getNarrationOfSpineItem: ({ spineItem }) => {
    // The clips your app has for this spine item, each with the cfi it reads.
    const clips = getClipsOfSpineItem(spineItem.item.id)

    return of({
      units: clips.map(({ cfi }) => ({ cfi })),
      play: ({ startUnitIndex }) =>
        from(clips.slice(startUnitIndex)).pipe(
          concatMap((clip, index) =>
            playClip(clip.url).pipe(
              map(() => ({ unitIndex: startUnitIndex + index })),
            ),
          ),
        ),
    })
  },
}
```

### Errors

A source that fails pauses the narration, with `hasError` set. `play()` tries again.

* **An error of `getNarrationOfSpineItem()`**: the narration pauses at that spine item. The enhancer does not ask the next source, and does not skip the spine item: the source that failed may be the one that narrates it. The next `play()` asks the sources again, from the first one.
* **An error of `play()`**: the narration pauses on the active unit. That is the last unit that was heard, or the unit that was about to be heard when none was. The next `play()` calls `play()` of the same narration, from that unit.
* **A unit whose cfi cannot be read**: the narration pauses at the spine item when it looks for the unit to start with. That is at a first start, and at a `playFromCfi()`.

A source that throws while its sound is stopped does not stop the command: the narration pauses, stops or is destroyed all the same.

A source that throws in `onPlaybackRequest()` does not pause the narration: the playback goes on with every source.

These errors are reported the way rxjs reports an error that no subscriber handles: `config.onUnhandledError` receives them. [Error handling](/learn/error-handling) says how to send them to an error tracker.
