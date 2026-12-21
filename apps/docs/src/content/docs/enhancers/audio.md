---
title: "Audio enhancer"
description: "Play audiobooks in the reader with @prose-reader/enhancer-audio: MP3, M4B and other tracks, play and seek controls, state$, and a frequency visualizer."
sidebar:
  label: "Audio"
---

This enhancer adds audiobook playback support to the reader. It detects audio spine items in the manifest, renders them using a dedicated audio renderer, and provides a reactive playback API with play/pause, seeking, track selection, and a real-time frequency visualizer. It uses the standard HTML5 Audio element internally and integrates with the reader's pagination and navigation.

:::note
The audio enhancer automatically builds a track list from spine items that have an audio MIME type or a recognized audio file extension (mp3, m4a, m4b, aac, ogg, oga, wav, flac, opus).
:::

### Getting started

<!-- npm-readme: @prose-reader/enhancer-audio install -->
```bash
npm install @prose-reader/enhancer-audio @prose-reader/core rxjs
```

Both are peer dependencies: the enhancer runs against the reader your app
creates, so it shares that reader's copies rather than bringing its own. It
needs the `@prose-reader/core` it was released with, or a later one of the same
major.

Connect the enhancer to your reader:

<!-- npm-readme: @prose-reader/enhancer-audio usage -->
```typescript
import { createReader } from "@prose-reader/core"
import { audioEnhancer } from "@prose-reader/enhancer-audio"

const createAppReader = audioEnhancer(createReader)

const reader = createAppReader({})

reader.load({ manifest })
```

The enhancer has no required configuration. When composing with other enhancers, wrap `createReader` as usual:

```typescript
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { audioEnhancer } from "@prose-reader/enhancer-audio"

const createAppReader = gesturesEnhancer(
  audioEnhancer(
    createReader
  )
)
```

:::note
We encourage you to visit the [prose reader demo](https://github.com/mbret/prose-reader/tree/master/apps/front/src/demo) to see how the enhancer is being used in a real world example.
:::

### How It Works

For the book the reader shows, the enhancer filters the manifest's spine items to build a list of audio tracks. For each audio spine item, a dedicated `AudioRenderer` is used instead of the default HTML renderer. This renderer produces a minimal placeholder page (pre-paginated, no iframe) since audio content has no visual document to display.

The first audio track at the pagination boundaries is the current track, including the one the book opens on: its source starts loading without any user action. Navigating off audio content stops playback and clears the current track.

Playback is handled by a single internal `HTMLAudioElement`. Track resources are resolved through the reader's resource handler, supporting blob URLs, direct URLs, and HTTP responses. When a track ends, the enhancer automatically advances to the next track in the current pagination window or navigates to the next page.

### API

The API is under the `audio` namespace.

#### `.play()`

Start playback of the current track.

```typescript
reader.audio.play()
```

#### `.pause()`

Pause playback.

```typescript
reader.audio.pause()
```

#### `.toggle()`

Toggle between play and pause.

```typescript
reader.audio.toggle()
```

#### `.setCurrentTime(value)` { #setcurrenttime-value }

Seek to a specific position in the current track.

```typescript
reader.audio.setCurrentTime(30) // seek to 30 seconds
```

#### `.select(trackId, options?)` { #select-trackid-options }

Select and load a specific audio track by its spine item id.

```typescript
reader.audio.select("track-3")
```

Options:

```typescript
type SelectAudioTrackOptions = {
  play?: boolean
  navigate?: boolean
}
```

* **`navigate`**: When not `false`, the reader will navigate to the spine item before loading the track. Defaults to navigating.
* **`play`**: Whether to start playback after selection.

```typescript
reader.audio.select("track-3", { play: true, navigate: true })
```

#### `.isAudioRenderer(renderer)` { #isaudiorenderer-renderer }

Type guard to check whether a given `DocumentRenderer` is an `AudioRenderer`.

```typescript
if (reader.audio.isAudioRenderer(renderer)) {
  // renderer is AudioRenderer
}
```

#### `.state` / `.state$` { #state-.stateusd }

Access the current playback state synchronously or as an RxJS observable.

```typescript
type AudioEnhancerState = {
  tracks: AudioTrack[]
  currentTrack: AudioTrack | undefined
  isPlaying: boolean
  isLoading: boolean
  hasError: boolean
  currentTime: number
  duration: number | undefined
}

type AudioTrack = {
  id: string
  href: string
  index: number
  mediaType: string | undefined
}
```

Synchronous access:

```typescript
const { isPlaying, currentTrack, currentTime, duration } = reader.audio.state
```

Reactive access:

```typescript
reader.audio.state$.subscribe((state) => {
  console.log(state.isPlaying, state.currentTime)
})
```

#### `.visualizer` / `.visualizer$` { #visualizer-.visualizerusd }

Access the audio frequency visualizer state synchronously or as an observable. The visualizer uses the Web Audio API to provide real-time frequency levels that can drive visual representations like waveforms or spectrum bars.

```typescript
type AudioVisualizerState = {
  levels: number[]
  isActive: boolean
  trackId: string | undefined
}
```

* **`levels`**: Array of frequency bin values (0–1 range) suitable for rendering a waveform or bar visualizer.
* **`isActive`**: Whether the visualizer is currently analyzing audio.
* **`trackId`**: The id of the track being visualized.

```typescript
reader.audio.visualizer$.subscribe(({ levels, isActive }) => {
  if (isActive) {
    renderWaveform(levels)
  }
})
```

#### `.visibleTrackIds$` { #visibletrackidsusd }

Observable that emits the audio track ids at the current pagination boundaries.

```typescript
reader.audio.visibleTrackIds$.subscribe((trackIds) => {
  console.log("Tracks at current page boundaries:", trackIds)
})
```

:::note
This is intentionally boundary-based and should not be interpreted as "every audio track currently visible on screen".
:::

### Playback Behavior

#### Track Resolution

Audio resources are resolved using the reader's resource handler. The enhancer supports multiple resource types: direct URLs, blob URLs from fetched responses, and track href fallbacks. Resolved URLs are cached to avoid redundant fetching.

#### End of Track

When a track finishes:

1. If there is a next track within the current pagination window, it is loaded automatically.
2. Otherwise, the reader navigates to the next page via `navigation.goToRightOrBottomSpineItem()`.

#### Error Handling

If the audio element refuses to play a track, because its source cannot be decoded or the browser's autoplay policy blocks it, the state is updated with `hasError: true` and playback returns to paused (`isPlaying: false`). Nothing is retried automatically: the next `play()`, or selecting another track, clears the flag and tries again. A play request cut short by `pause()` or by switching tracks is not an error.

#### Auto-Selection

When the user navigates pages, the enhancer automatically selects the first audio track visible in the new pagination window. If the user was playing before navigation, playback intent is preserved.

### React Integration

With [react-reader](/react-reader/getting-started), a component under `ReactReaderProvider` gets the reader from `useReader()`. Once you [declare the type of your reader](/react-reader/getting-started#using-the-reader), `reader.audio` is typed:

```tsx
import { useReader } from "@prose-reader/react-reader"
import { useObserve } from "reactjrx"

const MyAudioControls = () => {
  const reader = useReader()
  const { data: audioState } = useObserve(() => reader?.audio.state$, [reader])

  if (!reader || !audioState) return null

  return (
    <div>
      <button onClick={() => reader.audio.toggle()}>
        {audioState.isPlaying ? "Pause" : "Play"}
      </button>
      <span>
        {audioState.currentTime}s / {audioState.duration}s
      </span>
    </div>
  )
}
```

### Supported Formats

The enhancer recognizes spine items as audio based on MIME type (`audio/*`) or file extension:

| Extension | Format                    |
| --------- | ------------------------- |
| mp3       | MPEG Audio Layer 3        |
| m4a       | MPEG-4 Audio              |
| m4b       | MPEG-4 Audiobook          |
| aac       | Advanced Audio Coding     |
| ogg       | Ogg Vorbis                |
| oga       | Ogg Audio                 |
| wav       | Waveform Audio            |
| flac      | Free Lossless Audio Codec |
| opus      | Opus                      |

:::note
Actual browser playback support depends on the user's browser. The enhancer delegates decoding entirely to the HTML5 Audio element.
:::
