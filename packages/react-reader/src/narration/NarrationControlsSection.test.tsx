/* @vitest-environment happy-dom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import type {
  NarrationEnhancerAPI,
  NarrationState,
} from "@prose-reader/enhancer-narration"
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { LuPause, LuPlay } from "react-icons/lu"
import { BehaviorSubject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NarrationControlsSection } from "./NarrationControlsSection.tsx"

const activeUnit = {
  cfi: `epubcfi(/6/2!/4/2/1,:0,:10)`,
  spineItemIndex: 0,
  unitIndex: 0,
}

const idleState: NarrationState = {
  status: `idle`,
  activeUnit: undefined,
  endOfPlayback: undefined,
}
const loadingState: NarrationState = { status: `loading`, activeUnit }
const playingState: NarrationState = { status: `playing`, activeUnit }
const pausedState: NarrationState = {
  status: `paused`,
  activeUnit,
  hasError: false,
}
const failedState: NarrationState = { ...pausedState, hasError: true }

/**
 * The narration of a reader, in a state the test sets. As the enhancer does,
 * it gives its states as a plain observable: a hook cannot read the current
 * one from it before it subscribes.
 */
const createControlledNarration = (initialState: NarrationState) => {
  const stateSubject = new BehaviorSubject(initialState)
  const narration = {
    state$: stateSubject.asObservable(),
    get state() {
      return stateSubject.value
    },
    play: vi.fn(),
    playFromCfi: vi.fn(),
    pause: vi.fn(),
    stop: vi.fn(),
  } satisfies NarrationEnhancerAPI[`narration`]

  return {
    narration,
    setNarrationState: (state: NarrationState) => stateSubject.next(state),
  }
}

/** What an icon draws: the shapes inside its `svg`. */
const getShapesOfIcon = (icon: ReactElement) => {
  const iconContainer = document.createElement(`div`)

  iconContainer.innerHTML = renderToStaticMarkup(icon)

  return iconContainer.querySelector(`svg`)?.innerHTML
}

const PAUSE_ICON = getShapesOfIcon(<LuPause />)
const PLAY_ICON = getShapesOfIcon(<LuPlay />)

describe(`NarrationControlsSection`, () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  const render = async (narration: NarrationEnhancerAPI[`narration`]) => {
    await act(async () => {
      root.render(
        <ChakraProvider value={defaultSystem}>
          <NarrationControlsSection narration={narration} />
        </ChakraProvider>,
      )
    })
  }

  /** What the section shows, as a user sees and hears it. */
  const getShownControls = () => {
    const [playbackButton, stopButton] = container.querySelectorAll(`button`)
    const status = container.querySelector(`[role="status"]`)
    const spinner = container.querySelector(`.chakra-spinner`)

    return {
      playbackButton: playbackButton?.getAttribute(`aria-label`),
      playbackIcon: playbackButton?.querySelector(`svg`)?.innerHTML,
      stopButton: stopButton?.getAttribute(`aria-label`),
      isStopDisabled: stopButton?.disabled,
      status: status?.textContent,
      // After the text, a spinner that comes or goes does not move the text.
      hasSpinnerAfterStatus:
        !!status &&
        !!spinner &&
        (status.compareDocumentPosition(spinner) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
          0,
    }
  }

  const click = async (label: string) => {
    const button = container.querySelector<HTMLButtonElement>(
      `button[aria-label="${label}"]`,
    )

    if (!button) throw new Error(`No button "${label}"`)

    await act(async () => {
      button.click()
    })
  }

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement(`div`)
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it(`offers to read aloud while idle, with nothing to stop`, async () => {
    const { narration } = createControlledNarration(idleState)

    await render(narration)

    expect(getShownControls()).toEqual({
      playbackButton: `Start reading aloud`,
      playbackIcon: PLAY_ICON,
      stopButton: `Stop reading aloud`,
      isStopDisabled: true,
      status: `Read aloud`,
      hasSpinnerAfterStatus: false,
    })

    await click(`Start reading aloud`)

    expect(narration.play).toHaveBeenCalledTimes(1)
    expect(narration.pause).not.toHaveBeenCalled()
  })

  it.each([
    {
      name: `the narration reached the end of the book`,
      endOfPlayback: `endOfBook`,
      status: `End of the book`,
    },
    {
      name: `the book had nothing to narrate`,
      endOfPlayback: `nothingToNarrate`,
      status: `Nothing to read aloud`,
    },
  ] as const)(
    `says that $name, and offers to read aloud again`,
    async ({ endOfPlayback, status }) => {
      const { narration } = createControlledNarration({
        ...idleState,
        endOfPlayback,
      })

      await render(narration)

      expect(getShownControls()).toEqual({
        playbackButton: `Start reading aloud`,
        playbackIcon: PLAY_ICON,
        stopButton: `Stop reading aloud`,
        isStopDisabled: true,
        status,
        hasSpinnerAfterStatus: false,
      })
    },
  )

  it.each([
    {
      name: `playing`,
      state: playingState,
      hasSpinnerAfterStatus: false,
    },
    {
      name: `loading, before a unit is heard`,
      state: loadingState,
      hasSpinnerAfterStatus: true,
    },
  ])(
    `says that it reads aloud, and offers to pause and to stop, while $name`,
    async ({ state, hasSpinnerAfterStatus }) => {
      const { narration } = createControlledNarration(state)

      await render(narration)

      expect(getShownControls()).toEqual({
        playbackButton: `Pause reading aloud`,
        playbackIcon: PAUSE_ICON,
        stopButton: `Stop reading aloud`,
        isStopDisabled: false,
        status: `Reading aloud`,
        hasSpinnerAfterStatus,
      })

      await click(`Pause reading aloud`)

      expect(narration.pause).toHaveBeenCalledTimes(1)
      expect(narration.play).not.toHaveBeenCalled()

      await click(`Stop reading aloud`)

      expect(narration.stop).toHaveBeenCalledTimes(1)
    },
  )

  it.each([
    {
      name: `resume while paused`,
      state: pausedState,
      playbackButton: `Resume reading aloud`,
      status: `Reading paused`,
    },
    {
      name: `try again once a source failed`,
      state: failedState,
      playbackButton: `Try reading aloud again`,
      status: `Reading failed`,
    },
  ])(
    `offers to $name, and to stop`,
    async ({ state, playbackButton, status }) => {
      const { narration } = createControlledNarration(state)

      await render(narration)

      expect(getShownControls()).toEqual({
        playbackButton,
        playbackIcon: PLAY_ICON,
        stopButton: `Stop reading aloud`,
        isStopDisabled: false,
        status,
        hasSpinnerAfterStatus: false,
      })

      await click(playbackButton)

      expect(narration.play).toHaveBeenCalledTimes(1)
      expect(narration.pause).not.toHaveBeenCalled()
    },
  )

  it(`gives the text of a failure another style than the text of a pause`, async () => {
    const { narration, setNarrationState } =
      createControlledNarration(pausedState)
    const getStyleOfStatus = () =>
      container.querySelector(`[role="status"]`)?.className

    await render(narration)
    const styleWhilePaused = getStyleOfStatus()
    await act(async () => {
      setNarrationState(failedState)
    })
    const styleOnceFailed = getStyleOfStatus()
    await act(async () => {
      setNarrationState(playingState)
    })

    expect(styleOnceFailed).not.toBe(styleWhilePaused)
    expect(getStyleOfStatus(), `the style while playing`).toBe(styleWhilePaused)
  })

  it(`follows the states of the narration`, async () => {
    const { narration, setNarrationState } =
      createControlledNarration(idleState)
    const shownStatuses: (string | null | undefined)[] = []

    await render(narration)

    for (const state of [loadingState, playingState, pausedState, idleState]) {
      await act(async () => {
        setNarrationState(state)
      })
      shownStatuses.push(getShownControls().status)
    }

    expect(shownStatuses).toEqual([
      `Reading aloud`,
      `Reading aloud`,
      `Reading paused`,
      `Read aloud`,
    ])
  })

  it(`shows the state of the narration from its first render, as for a narration that plays before the view mounts`, () => {
    const { narration } = createControlledNarration(playingState)

    // A render with no effect: what the section shows before it listens to
    // the narration.
    const firstRender = renderToStaticMarkup(
      <ChakraProvider value={defaultSystem}>
        <NarrationControlsSection narration={narration} />
      </ChakraProvider>,
    )

    expect(firstRender).toContain(`Reading aloud`)
    expect(firstRender).toContain(`aria-label="Pause reading aloud"`)
  })

  it(`shows and plays the narration of the next reader once the reader is replaced`, async () => {
    const narrationOfFirstReader = createControlledNarration(playingState)
    const narrationOfNextReader = createControlledNarration(idleState)

    await render(narrationOfFirstReader.narration)
    await render(narrationOfNextReader.narration)

    expect(getShownControls()).toMatchObject({
      playbackButton: `Start reading aloud`,
      status: `Read aloud`,
      isStopDisabled: true,
    })

    // The first reader is destroyed: what it does next is not shown.
    await act(async () => {
      narrationOfFirstReader.setNarrationState(pausedState)
    })

    expect(getShownControls().status).toBe(`Read aloud`)

    await click(`Start reading aloud`)

    expect(narrationOfNextReader.narration.play).toHaveBeenCalledTimes(1)
    expect(narrationOfFirstReader.narration.play).not.toHaveBeenCalled()
  })
})
