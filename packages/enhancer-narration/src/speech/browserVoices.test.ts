// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  installNarrationReaderTestEnvironment,
  mountNarrationReader,
} from "../tests/narrationReader.ts"
import { browserVoices } from "./browserVoices.ts"
import { speech } from "./speech.ts"
import type { SpeechEvent } from "./types.ts"

installNarrationReaderTestEnvironment()

/** What the engine sets on an utterance, and the handlers it gives it. */
class FakeUtterance {
  lang = ""
  voice: SpeechSynthesisVoice | null = null
  onstart: (() => void) | null = null
  onend: (() => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null

  constructor(public text: string) {}
}

/** The speech synthesis of a page, which speaks only what a test tells it. */
class FakeSpeechSynthesis extends EventTarget {
  voices: SpeechSynthesisVoice[] = []
  spokenUtterances: FakeUtterance[] = []
  numberOfCancels = 0
  /** What the page asked of it, in order: `speak:<text>` or `cancel`. */
  calls: string[] = []

  getVoices() {
    return this.voices
  }

  speak(utterance: FakeUtterance) {
    this.spokenUtterances.push(utterance)
    this.calls.push(`speak:${utterance.text}`)
  }

  cancel() {
    this.numberOfCancels++
    this.calls.push("cancel")
  }
}

const createVoice = (
  name: string,
  lang: string,
  { localService = true, voiceURI = name } = {},
): SpeechSynthesisVoice => ({
  name,
  lang,
  default: false,
  localService,
  voiceURI,
})

let speechSynthesis: FakeSpeechSynthesis

/** jsdom has no speech synthesis: a page without one is a page as it is. */
const removeSpeechSynthesisOfPage = () => {
  Reflect.deleteProperty(globalThis, "speechSynthesis")
  Reflect.deleteProperty(globalThis, "SpeechSynthesisUtterance")
}

beforeEach(() => {
  speechSynthesis = new FakeSpeechSynthesis()
  Object.defineProperty(globalThis, "speechSynthesis", {
    configurable: true,
    value: speechSynthesis,
  })
  Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
    configurable: true,
    value: FakeUtterance,
  })
})

afterEach(removeSpeechSynthesisOfPage)

const getLatestUtterance = () => {
  const utterance = speechSynthesis.spokenUtterances.at(-1)

  if (!utterance) throw new Error("the browser was asked to speak nothing")

  return utterance
}

/** Asks the engine to speak, and records what it reports. */
const speakAndRecord = (
  engine: ReturnType<typeof browserVoices>,
  params: { text: string; language: string | undefined },
) => {
  const events: SpeechEvent[] = []
  const errors: unknown[] = []
  let isComplete = false
  const subscription = engine.speak(params).subscribe({
    next: (event) => events.push(event),
    error: (error: unknown) => errors.push(error),
    complete: () => {
      isComplete = true
    },
  })

  return {
    events,
    errors,
    subscription,
    get isComplete() {
      return isComplete
    },
  }
}

describe("browserVoices", () => {
  it("asks the browser to speak the text, in the language of the text", () => {
    speakAndRecord(browserVoices(), { text: "Bonjour.", language: "fr" })

    expect(speechSynthesis.spokenUtterances).toHaveLength(1)
    expect(getLatestUtterance()).toMatchObject({
      text: "Bonjour.",
      lang: "fr",
      voice: null,
    })
  })

  it("leaves the language to the browser for a text that names none", () => {
    speakAndRecord(browserVoices(), { text: "Hello.", language: undefined })

    expect(getLatestUtterance().lang).toBe("")
  })

  it("reports the voice once the browser starts it, and completes once the browser ends it", () => {
    const spoken = speakAndRecord(browserVoices(), {
      text: "Hello.",
      language: "en",
    })

    expect(spoken.events).toEqual([])

    getLatestUtterance().onstart?.()

    expect(spoken.events).toEqual([{ type: "start" }])
    expect(spoken.isComplete).toBe(false)

    getLatestUtterance().onend?.()

    expect(spoken.isComplete).toBe(true)
  })

  it("fails with the reason the browser gives", () => {
    const spoken = speakAndRecord(browserVoices(), {
      text: "Hello.",
      language: "en",
    })

    getLatestUtterance().onerror?.({ error: "synthesis-failed" })

    expect(spoken.errors).toEqual([
      new Error("The browser could not speak the text: synthesis-failed"),
    ])
  })

  it("stops the voice of a text that is still spoken when it is unsubscribed from", () => {
    const spoken = speakAndRecord(browserVoices(), {
      text: "Hello.",
      language: "en",
    })

    getLatestUtterance().onstart?.()
    spoken.subscription.unsubscribe()

    expect(speechSynthesis.numberOfCancels).toBe(1)
  })

  it("hears nothing more of a text it stopped, which a browser reports as an error", () => {
    const spoken = speakAndRecord(browserVoices(), {
      text: "Hello.",
      language: "en",
    })
    const utterance = getLatestUtterance()

    spoken.subscription.unsubscribe()

    expect(utterance).toMatchObject({
      onstart: null,
      onend: null,
      onerror: null,
    })
  })

  it.each([
    {
      title: "ended",
      endSpeech: (utterance: FakeUtterance) => utterance.onend?.(),
    },
    {
      title: "failed",
      endSpeech: (utterance: FakeUtterance) =>
        utterance.onerror?.({ error: "synthesis-failed" }),
    },
  ])(
    "leaves the queue of the browser as it is after a text that $title",
    ({ endSpeech }) => {
      speakAndRecord(browserVoices(), { text: "Hello.", language: "en" })

      endSpeech(getLatestUtterance())

      expect(speechSynthesis.numberOfCancels).toBe(0)
    },
  )

  it("speaks with the voice that getVoice picks, in the language of that voice", () => {
    const frenchVoice = createVoice("Amélie", "fr-CA")
    const getVoice = vi.fn(() => frenchVoice)

    speechSynthesis.voices = [
      createVoice("Samantha", "en-US"),
      frenchVoice,
      createVoice("Thomas (Premium)", "fr-FR"),
    ]
    speakAndRecord(browserVoices({ getVoice }), {
      text: "Bonjour.",
      language: "fr",
    })

    expect(getVoice).toHaveBeenCalledWith({
      language: "fr",
      voices: speechSynthesis.voices,
    })
    expect(getLatestUtterance()).toMatchObject({
      voice: frenchVoice,
      lang: "fr-CA",
    })
  })

  it("lets the browser pick the voice when getVoice picks none", () => {
    speakAndRecord(browserVoices({ getVoice: () => undefined }), {
      text: "Bonjour.",
      language: "fr",
    })

    expect(getLatestUtterance()).toMatchObject({ voice: null, lang: "fr" })
  })

  it("asks getVoice for each text, so the voice can change between two texts", () => {
    const voices = [
      createVoice("Samantha", "en-US"),
      createVoice("Alex", "en-US"),
    ]
    let pickedVoice = voices[0]
    const engine = browserVoices({ getVoice: () => pickedVoice })

    speakAndRecord(engine, { text: "One.", language: "en" })
    pickedVoice = voices[1]
    speakAndRecord(engine, { text: "Two.", language: "en" })

    expect(
      speechSynthesis.spokenUtterances.map(({ voice }) => voice?.name),
    ).toEqual(["Samantha", "Alex"])
  })

  it.each<{
    title: string
    voices: SpeechSynthesisVoice[]
    language: string | undefined
    includeRemoteVoices?: boolean
    nameOfPickedVoice: string | undefined
  }>([
    {
      title: "the Premium voice of the language, before an Enhanced one",
      voices: [
        createVoice("Samantha", "en-US"),
        createVoice("Evan (Enhanced)", "en-US"),
        createVoice("Ava (Premium)", "en-US"),
      ],
      language: "en",
      nameOfPickedVoice: "Ava (Premium)",
    },
    {
      title: "the voice that Safari names enhanced in its URI",
      voices: [
        createVoice("Samantha", "en-US", {
          voiceURI: "com.apple.voice.compact.en-US.Samantha",
        }),
        createVoice("Allison", "en-US", {
          voiceURI: "com.apple.voice.enhanced.en-US.Allison",
        }),
      ],
      language: "en_US",
      nameOfPickedVoice: "Allison",
    },
    {
      title: "no voice where the device has only plain voices for the language",
      voices: [
        createVoice("Samantha", "en-US"),
        createVoice("Thomas (Premium)", "fr-FR"),
      ],
      language: "en",
      nameOfPickedVoice: undefined,
    },
    {
      title: "no voice of another region for a text that names its region",
      voices: [createVoice("Amélie (Enhanced)", "fr-CA")],
      language: "fr-FR",
      nameOfPickedVoice: undefined,
    },
    {
      title:
        "the voice of the most common region for a text that names no region",
      voices: [
        createVoice("Daniel (Enhanced)", "en-GB"),
        createVoice("Samantha (Enhanced)", "en-US"),
      ],
      language: "en",
      nameOfPickedVoice: "Samantha (Enhanced)",
    },
    {
      title:
        "the voice of the most common region of the script that a text names",
      voices: [
        createVoice("Tingting (Enhanced)", "zh-CN"),
        createVoice("Meijia (Enhanced)", "zh-TW"),
      ],
      language: "zh-Hant",
      nameOfPickedVoice: "Meijia (Enhanced)",
    },
    {
      title: "no remote voice",
      voices: [
        createVoice(
          "Microsoft Aria Online (Natural) - English (United States)",
          "en-US",
          { localService: false },
        ),
      ],
      language: "en-US",
      nameOfPickedVoice: undefined,
    },
    {
      title: "a remote voice once the remote voices are included",
      voices: [
        createVoice(
          "Microsoft Aria Online (Natural) - English (United States)",
          "en-US",
          { localService: false },
        ),
      ],
      language: "en-US",
      includeRemoteVoices: true,
      nameOfPickedVoice:
        "Microsoft Aria Online (Natural) - English (United States)",
    },
    {
      title: "a voice of the device before a remote one of the same quality",
      voices: [
        createVoice(
          "Microsoft Aria Online (Natural) - English (United States)",
          "en-US",
          { localService: false },
        ),
        createVoice(
          "Microsoft Sonia (Natural) - English (United Kingdom)",
          "en-GB",
        ),
      ],
      language: "en",
      includeRemoteVoices: true,
      nameOfPickedVoice: "Microsoft Sonia (Natural) - English (United Kingdom)",
    },
    {
      title: "no voice for a text that names no language",
      voices: [createVoice("Ava (Premium)", "en-US")],
      language: undefined,
      nameOfPickedVoice: undefined,
    },
  ])(
    "picks $title, when getVoice picks none",
    ({ voices, language, includeRemoteVoices, nameOfPickedVoice }) => {
      speechSynthesis.voices = voices
      speakAndRecord(
        browserVoices({ getVoice: () => undefined, includeRemoteVoices }),
        { text: "Hello.", language },
      )

      expect(getLatestUtterance().voice?.name).toBe(nameOfPickedVoice)
    },
  )

  it("asks the browser for its voices once created, so that a browser that loads them late has them for the first text", () => {
    const getVoices = vi.spyOn(speechSynthesis, "getVoices")

    browserVoices()

    expect(getVoices).toHaveBeenCalledTimes(1)
  })

  it("opens the speech of the page when a playback is requested: it asks for an empty text, and takes it out of the queue at once", () => {
    browserVoices().onPlaybackRequest?.()

    expect(speechSynthesis.calls).toEqual(["speak:", "cancel"])
  })

  it("opens the speech of the page at each requested playback, until the browser started a text", () => {
    const engine = browserVoices()

    engine.onPlaybackRequest?.()
    speakAndRecord(engine, { text: "Hello.", language: "en" })
    const utteranceOfText = getLatestUtterance()
    // The browser did not start the text yet: the page may not speak.
    engine.onPlaybackRequest?.()
    utteranceOfText.onstart?.()
    engine.onPlaybackRequest?.()

    expect(speechSynthesis.calls).toEqual([
      "speak:",
      "cancel",
      "speak:Hello.",
      "speak:",
      "cancel",
    ])
  })

  it("does nothing at a requested playback where the browser has no speech synthesis", () => {
    removeSpeechSynthesisOfPage()

    expect(() => browserVoices().onPlaybackRequest?.()).not.toThrow()
  })

  it("fails where the browser has no speech synthesis", () => {
    removeSpeechSynthesisOfPage()

    const spoken = speakAndRecord(browserVoices(), {
      text: "Hello.",
      language: "en",
    })

    expect(spoken.errors).toEqual([
      new Error("This browser has no speech synthesis"),
    ])
  })
})

describe("browserVoices, the voices of the browser", () => {
  it("gives the voices the browser has, and again each time the browser changes them", () => {
    const voicesReceived: string[][] = []
    const subscription = browserVoices().voices$.subscribe((voices) =>
      voicesReceived.push(voices.map(({ name }) => name)),
    )

    // A browser can load its voices after the page.
    speechSynthesis.voices = [createVoice("Samantha", "en-US")]
    speechSynthesis.dispatchEvent(new Event("voiceschanged"))

    expect(voicesReceived).toEqual([[], ["Samantha"]])

    subscription.unsubscribe()
    speechSynthesis.dispatchEvent(new Event("voiceschanged"))

    expect(voicesReceived).toHaveLength(2)
  })

  it("gives the voices once where the speech synthesis has no events, as in an older Safari", () => {
    const voicesReceived: string[][] = []

    speechSynthesis.voices = [createVoice("Samantha", "en-US")]
    Object.defineProperty(speechSynthesis, "addEventListener", {
      value: undefined,
    })
    browserVoices().voices$.subscribe((voices) =>
      voicesReceived.push(voices.map(({ name }) => name)),
    )

    expect(voicesReceived).toEqual([["Samantha"]])
  })

  it("gives no voice where the browser has no speech synthesis", () => {
    removeSpeechSynthesisOfPage()

    const voicesReceived: SpeechSynthesisVoice[][] = []

    browserVoices().voices$.subscribe((voices) => voicesReceived.push(voices))

    expect(voicesReceived).toEqual([[]])
  })
})

describe("browserVoices, as the engine of the speech source", () => {
  const mountReaderSpokenByBrowser = () =>
    mountNarrationReader([speech({ engine: browserVoices() })], {
      htmlDocuments: {
        getBodyHtmlOfSpineItem: () => `<p>First sentence. Second sentence.</p>`,
      },
    })

  it("speaks a sentence once the browser ended the one before, and plays the one the browser started", async () => {
    const reader = await mountReaderSpokenByBrowser()

    reader.narration.play()

    // The speech of the page is opened in the call of `play()`, before the
    // first sentence, which does not wait behind the empty text.
    expect(speechSynthesis.calls).toEqual([
      "speak:",
      "cancel",
      "speak:First sentence.",
    ])
    expect(reader.narration.state.status).toBe("loading")

    getLatestUtterance().onstart?.()

    expect(reader.narration.state).toMatchObject({
      status: "playing",
      activeUnit: { unitIndex: 0 },
    })

    getLatestUtterance().onend?.()

    // The browser ended the first sentence itself: nothing stopped it.
    expect(speechSynthesis.calls).toEqual([
      "speak:",
      "cancel",
      "speak:First sentence.",
      "speak:Second sentence.",
    ])
  })

  it("stops the voice of the browser on pause, and speaks the sentence again on play", async () => {
    const reader = await mountReaderSpokenByBrowser()

    reader.narration.play()
    getLatestUtterance().onstart?.()
    reader.narration.pause()
    reader.narration.play()

    // The browser started a text: the speech of the page is not opened again.
    expect(speechSynthesis.calls).toEqual([
      "speak:",
      "cancel",
      "speak:First sentence.",
      "cancel",
      "speak:First sentence.",
    ])
  })
})
