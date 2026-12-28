// @vitest-environment jsdom
import type { Reader } from "@prose-reader/core"
import type { PanEvent, PanRecognizer } from "gesturx"
import { BehaviorSubject, Subject } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { GesturesSettingsManager } from "../SettingsManager.ts"
import type { InputSettings } from "../types.ts"
import { registerPan } from "./pan.ts"

const createPanEvent = (
  type: PanEvent["type"],
  deltaX: number,
  deltaY: number,
): PanEvent => {
  // Cast: the pan implementation under test never reads PointerEvent-specific fields.
  const event = new Event("pointermove") as PointerEvent

  return {
    type,
    center: { x: 0, y: 0 },
    event,
    pointers: [event],
    deltaTime: 0,
    deltaX,
    deltaY,
    velocityX: 0,
    velocityY: 0,
    overallVelocityX: 0,
    overallVelocityY: 0,
    startTime: 0,
    rotation: 0,
    distance: 0,
  }
}

const createHarness = ({
  currentScale,
  isZooming,
  panNavigation,
}: {
  currentScale: number
  isZooming: boolean
  panNavigation: InputSettings["panNavigation"]
}) => {
  const events$ = new Subject<PanEvent>()
  const zoomState = {
    isZooming,
    currentScale,
    currentPosition: { x: 0, y: 0 },
  }
  const panNavigatorState = {
    isStarted: false,
    lastDelta: { x: 0, y: 0 },
  }
  const move = vi.fn((position: { x: number; y: number }) => {
    zoomState.currentPosition = position
  })
  const start = vi.fn((delta: { x: number; y: number }) => {
    panNavigatorState.isStarted = true
    panNavigatorState.lastDelta = delta
  })
  const stop = vi.fn(() => {
    panNavigatorState.isStarted = false
  })
  const panMoveTo = vi.fn((delta: { x: number; y: number }) => {
    panNavigatorState.lastDelta = delta
  })

  const readerSettingsValues = { computedPageTurnMode: "controlled" }

  // Cast: the pan and the gestures settings read only this much of the reader.
  const reader = {
    settings: {
      values: readerSettingsValues,
      values$: new BehaviorSubject(readerSettingsValues),
    },
    zoom: {
      state: zoomState,
      move,
    },
    navigation: {
      panNavigator: {
        value: panNavigatorState,
        start,
        panMoveTo,
        stop,
      },
    },
  } as unknown as Reader

  const settingsManager = new GesturesSettingsManager({ panNavigation }, reader)

  const panEvents: PanEvent[] = []

  const subscription = registerPan({
    // Cast: registerPan only reads the recognizer's events stream.
    recognizer: { events$ } as unknown as PanRecognizer,
    reader,
    settingsManager,
  }).subscribe(({ gestureEvent }) => {
    panEvents.push(gestureEvent)
  })

  return {
    events$,
    settingsManager,
    zoomState,
    move,
    panEvents,
    panMoveTo,
    start,
    stop,
    subscription,
  }
}

describe("registerPan", () => {
  it("allows zoom panning when pan navigation is disabled", () => {
    const { events$, move, panEvents, start, subscription } = createHarness({
      currentScale: 2,
      isZooming: true,
      panNavigation: false,
    })

    events$.next(createPanEvent("panStart", 0, 0))
    events$.next(createPanEvent("panMove", 10, 5))

    subscription.unsubscribe()

    expect(move).toHaveBeenCalledWith(
      { x: 10, y: 5 },
      { constrain: "within-viewport" },
    )
    expect(start).not.toHaveBeenCalled()
    expect(panEvents.map(({ type }) => type)).toEqual(["panStart", "panMove"])
  })

  it("does not navigate for disabled pan navigation outside zoom", () => {
    const { events$, move, start, subscription } = createHarness({
      currentScale: 1,
      isZooming: false,
      panNavigation: false,
    })

    events$.next(createPanEvent("panStart", 0, 0))
    events$.next(createPanEvent("panMove", 10, 5))

    subscription.unsubscribe()

    expect(move).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
  })
})

/**
 * The pan navigator holds the navigation from `start()` to `stop()`: while it
 * is held, the reader neither restores, paginates nor moves the reading
 * position. A pan that moved the page has to stop it however it ends.
 */
describe("registerPan stopping the pan navigator", () => {
  type Harness = ReturnType<typeof createHarness>

  it.each<[string, (harness: Harness) => void, { x: number; y: number }]>([
    [
      "it ends",
      ({ events$ }) => events$.next(createPanEvent("panEnd", 30, 0)),
      { x: 30, y: 0 },
    ],
    [
      "panNavigation changes before it ends",
      ({ settingsManager }) => settingsManager.update({ panNavigation: false }),
      { x: 20, y: 0 },
    ],
    [
      "it ends zoomed in",
      ({ events$, zoomState }) => {
        zoomState.isZooming = true
        zoomState.currentScale = 2
        events$.next(createPanEvent("panEnd", 30, 0))
      },
      { x: 20, y: 0 },
    ],
    [
      "its gestures are unsubscribed from, as when the reader is destroyed",
      ({ subscription }) => subscription.unsubscribe(),
      { x: 20, y: 0 },
    ],
  ])("stops it once when %s, where the page was left", (_, end, landing) => {
    const harness = createHarness({
      currentScale: 1,
      isZooming: false,
      panNavigation: "pan",
    })
    const { events$, start, stop } = harness

    events$.next(createPanEvent("panStart", 0, 0))
    events$.next(createPanEvent("panMove", 10, 0))
    events$.next(createPanEvent("panMove", 20, 0))

    expect(start).toHaveBeenCalledTimes(1)

    end(harness)

    expect(stop.mock.calls).toEqual([[landing]])

    harness.subscription.unsubscribe()

    expect(stop).toHaveBeenCalledTimes(1)
  })

  it("goes on through a change of the other gestures settings", () => {
    const { events$, panEvents, panMoveTo, settingsManager, start, stop } =
      createHarness({
        currentScale: 1,
        isZooming: false,
        panNavigation: "pan",
      })

    events$.next(createPanEvent("panStart", 0, 0))
    events$.next(createPanEvent("panMove", 10, 0))
    settingsManager.update({
      zoomMaxScale: 4,
      pinchCancelPan: false,
      ignore: [".bookmark"],
    })
    events$.next(createPanEvent("panMove", 20, 0))
    events$.next(createPanEvent("panEnd", 30, 0))

    expect(start).toHaveBeenCalledTimes(1)
    expect(panMoveTo.mock.calls).toEqual([[{ x: 20, y: 0 }]])
    expect(stop.mock.calls).toEqual([[{ x: 30, y: 0 }]])
    expect(panEvents.map(({ type }) => type)).toEqual([
      "panStart",
      "panMove",
      "panMove",
      "panEnd",
    ])
  })

  it("stops nothing for a pan that did not move the page", () => {
    const { events$, stop, subscription } = createHarness({
      currentScale: 2,
      isZooming: true,
      panNavigation: "pan",
    })

    events$.next(createPanEvent("panStart", 0, 0))
    events$.next(createPanEvent("panMove", 10, 5))
    events$.next(createPanEvent("panEnd", 20, 5))
    subscription.unsubscribe()

    expect(stop).not.toHaveBeenCalled()
  })
})
