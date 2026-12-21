---
title: "Narration enhancer"
description: "Read a book aloud with @prose-reader/enhancer-narration: one player, with play, pause and the unit being heard, for every source that can narrate a book."
sidebar:
  label: "Narration"
---

This enhancer reads a book aloud. It is one player for everything that can narrate a book: a voice that speaks the text, the recorded narration an EPUB ships, or a source of your own. The enhancer decides what is heard and when. A **source** gives it the pieces of the book it can make heard, and their sound.

## Getting Started

<!-- npm-readme: @prose-reader/enhancer-narration install -->
```bash
npm install @prose-reader/enhancer-narration @prose-reader/core rxjs
```

Both are peer dependencies: the enhancer runs against the reader your app
creates, so it shares that reader's copies rather than bringing its own. It
needs the `@prose-reader/core` it was released with, or a later one of the same
major. Its `rxjs` range is `^7.5.5`, the same as core's.

Connect the enhancer to your reader, with the sources it may use:

<!-- npm-readme: @prose-reader/enhancer-narration usage -->
```typescript
import { createReader } from "@prose-reader/core"
import {
  browserVoices,
  narrationEnhancer,
  speech,
} from "@prose-reader/enhancer-narration"

const createAppReader = narrationEnhancer(createReader)

const reader = createAppReader({
  narration: {
    // Speaks the text of the book with the voices of the browser.
    sources: [speech({ engine: browserVoices() })],
  },
})

reader.load({ manifest })

// From a click or a tap: some browsers let a page make sound only from one.
playButton.addEventListener("click", () => {
  reader.narration.play()
})
```

`sources` is required, and its order is a priority. For each spine item, the narration comes from the first source that has something for it. A source is one of the [sources of the package](#sources), or [one you write](#writing-a-source).

`highlightColor` is optional. It is the color of [the active unit on the page](#the-active-unit-on-the-page).

## How It Works

The narration goes through the book one spine item at a time. A source cuts a spine item into **units**. A unit is a piece of the book that the source can make heard, such as a sentence. The unit the narration is on is the **active unit**.

`play()` starts on the first visible page. When a source has played the last unit of a spine item, the narration continues with the next spine item, and skips one that no source has units for. After the last spine item, the narration returns to `idle`.

The narration skips a spine item with no text, such as an image, and does not make the reader load it. A [renderer](/learn/renderers#writing-a-renderer) of your own says that it has no text with `mayContainText`.

While it plays, the enhancer [marks the active unit on the page](#the-active-unit-on-the-page), and the reader [follows the narration](#the-reader-follows-the-narration).

## API

The API is under the `narration` namespace. The package exports its types.

Code that receives a reader can check for `__PROSE_READER_ENHANCER_NARRATION`
to know whether it was created with this enhancer.

### `.play()`

Starts the narration on the first visible page, or resumes a paused one from the active unit. It does nothing while a playback is under way.

```typescript
reader.narration.play()
```

Call `play()` and `playFromCfi()` from a click or a tap: some browsers let a page make sound only from one.

### `.playFromCfi()`

Plays from a cfi, whatever the narration was doing. Use it to read aloud from a selection, or from a place the user points at. The narration begins with the unit the cfi is in, or with the next unit.

```typescript
reader.narration.playFromCfi(cfi)
```

### `.pause()`

Stops the sound and keeps the place of the narration. `play()` resumes from the start of the active unit.

```typescript
reader.narration.pause()
```

### `.stop()`

Stops the sound and forgets the place of the narration. The next `play()` starts on the first visible page again.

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

* **`activeUnit`**: the unit the narration is on. It is `undefined` while the narration does not know the unit to start with yet, such as at a first start.
* **`endOfPlayback`**: how the latest playback ended, when it ended by itself: `endOfBook`, or `nothingToNarrate` when it made no unit heard, as on a comic. It is `undefined` before a first playback, and after `stop()`.
* **`hasError`**: whether a source paused the narration by failing, see [Errors](#errors).

```typescript
reader.narration.state$.subscribe(({ status, activeUnit }) => {
  console.log(status, activeUnit?.cfi)
})
```

### `.hasNothingToNarrate`

Whether no spine item of the book shown may contain text, as in a comic. Use it to disable a control of the narration. `hasNothingToNarrate$` gives it as soon as you subscribe, then each time the book shown changes it.

```typescript
reader.narration.hasNothingToNarrate$.subscribe((hasNothingToNarrate) => {
  playButton.disabled = hasNothingToNarrate
})
```

## The active unit on the page

The enhancer paints the active unit in the book: the sentence being read is marked on the page. It paints it with [`@prose-reader/highlight`](/highlight), which installs with the enhancer. The highlight does not change the document of the book, and a tap goes through it.

The color is a yellow by default, `rgb(255 213 0)`. The highlight paints it [partly transparent](/highlight#painting-a-range), so the text shows through. To change it, give the enhancer a `highlightColor`, as a CSS color:

```typescript
const reader = createAppReader({
  narration: {
    sources: [speech({ engine: browserVoices() })],
    highlightColor: "rebeccapurple",
  },
})

reader.load({ manifest })
```

The color can be a custom property of your style sheet, such as `var(--narration-color)`. The highlight then follows its value, for example one per theme.

To style the highlight further, select its element by the `data-prose-reader-narration-active-unit` attribute. [Adding to a highlight](/highlight#adding-to-a-highlight) tells what you can style.

## The reader follows the narration

The reader turns the page with the narration. When the narration reaches a unit that the reader does not show, the reader goes to the page that unit starts on.

A reader that is asked to go elsewhere is left there: a page turn of the user, a link, a `navigate()` of the app. The narration plays on. The reader follows again once it shows the active unit, and at the next `play()` or `playFromCfi()`.

In [scrollable mode](/learn/page-turn-mode#scrollable-mode), the reader goes to the start of the spine item that the narration reaches, and does not scroll inside it.

## React Integration

[React Reader](/react-reader/getting-started#read-aloud) has a Read aloud button in the bottom bar of its quick menu when the reader has this enhancer. The button shows play, pause and stop for the narration.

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

The source reads the document that the reader loads for a spine item: an HTML or XHTML document, or the text layer of a PDF page. It leaves out what is not read aloud, such as the mark of a note, a page number of the print edition and an element marked as hidden.

The reader loads a document only while its container has a size: under `display: none`, the narration waits at a spine item that is not loaded yet.

#### `browserVoices()`

A speech engine that speaks with the voices of the browser, through the Web Speech API. It needs no key. Most voices are those of the device. Chrome and Edge also list remote voices, which a server makes: their `localService` is `false`.

* **`getVoice`** (option) picks the voice of each text among the voices of the browser. Without it, or when it gives `undefined`, the engine picks a voice of higher quality that the device has for the language of the text, such as a Premium voice of macOS. Where it knows none, the browser picks.
* **`includeRemoteVoices`** (option) lets the engine also pick a remote voice, such as an "Online (Natural)" voice of Edge. A remote voice needs the network, and its maker receives each text. It is `false` by default. Where the engine picks no voice, a browser can still use a remote one.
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

* Some browsers have no speech synthesis, such as an Android WebView. The narration then pauses with `hasError`. Check `"speechSynthesis" in window` before you offer read aloud, or give the source another engine.
* A page has one speech synthesis: the narration and any other speech of the page stop each other.
* The voices, their languages and their quality depend on the device. In `getVoice`, prefer a voice whose `localService` is `true`: Chrome can stop a remote voice in the middle of a long sentence.
:::

#### Writing a speech engine

An engine is an object with one required method, `speak()`. The source calls it for one sentence at a time, with the language that the document names for it.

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

* **`speak()`** emits `start` once the voice is **heard**, not when the sound is asked for or fetched, and completes once the text was spoken. Unsubscribing stops the voice. An error pauses the narration, see [Errors](#errors).
* **`onPlaybackRequest()`** is optional. The source calls it in the same call as the `play()` or the `playFromCfi()` of the narration, which an app makes from a click or a tap. An engine does there what a browser allows only in the click itself, as `browserVoices()` does for the speech of the page.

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

A source is an object with one required method, `getNarrationOfSpineItem()`. The enhancer calls it each time the narration reaches a spine item. The doc comments of the types give the finer rules of the contract.

```typescript
type NarrationSource = {
  getNarrationOfSpineItem: (params: {
    reader: Reader
    book: ReaderBook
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
* **`units`** are the units of the spine item, in reading order. The `cfi` of a unit is the range of its text: `reader.book.cfi.generateCfiFromRange(range, spineItem.item)` gives it from a DOM range. Both ends of the range have to be in a text node.
* **`play()`** makes the units heard in order, from the one at `startUnitIndex` to the last one. It emits the index of a unit when that unit starts to be **heard**, and completes once the last unit was heard. Unsubscribing stops the sound. The enhancer calls it again to resume after a pause.
* **`onPlaybackRequest()`** is optional. The enhancer calls it in the same call as a `play()` or a `playFromCfi()` that starts a playback: do there what a browser allows only in the click itself.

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

## Errors

A source that fails pauses the narration, with `hasError` set. `play()` tries again from the same place.

The error is reported the way rxjs reports an error that no subscriber handles: `config.onUnhandledError` receives it. [Error handling](/learn/error-handling) says how to send it to an error tracker.
