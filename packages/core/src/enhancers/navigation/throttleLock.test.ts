// @vitest-environment jsdom
import { of, Subject } from "rxjs"
import { beforeAll, describe, expect, it, onTestFinished, vi } from "vitest"
import { createReaderWithEnhancers } from "../../createReaderWithEnhancer.ts"
import {
  createPrePaginatedManifest,
  installReaderTestEnvironment,
} from "../../tests/readerHarness.ts"

installReaderTestEnvironment()

/** jsdom has no IntersectionObserver, and nothing here depends on it. */
class InertIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal("IntersectionObserver", InertIntersectionObserver)
})

describe("throttleLock", () => {
  /**
   * An app subscribes to it while the reader shows no book yet, as
   * react-reader's scrubber does: its trigger then emits its current value.
   */
  it("holds no lock while the reader shows no book, and holds one during a burst once it shows a book", () => {
    vi.useFakeTimers()

    const reader = createReaderWithEnhancers({})

    onTestFinished(() => reader.destroy())

    const trigger = new Subject<number>()
    const errors: unknown[] = []
    const lockStates: boolean[] = []

    reader.navigation.isLocked$.subscribe((isLocked) => {
      lockStates.push(isLocked)
    })
    reader.navigation
      .throttleLock({ duration: 100, trigger })
      .subscribe({ error: (error) => errors.push(error) })

    trigger.next(0)
    vi.advanceTimersByTime(100)

    expect(errors, "the errors of the throttled stream").toEqual([])

    reader.load({
      manifest: createPrePaginatedManifest(),
      getResource: () => of(new Response("", { status: 200 })),
    })
    lockStates.length = 0

    trigger.next(1)
    trigger.next(2)

    // The first value passes at once, and the next one waits for the end of
    // the burst with the lock held.
    expect(lockStates, "whether a lock is held, from the load on").toEqual([
      true,
      false,
      true,
    ])

    vi.advanceTimersByTime(100)

    expect(lockStates.at(-1), "whether a lock is held after the burst").toBe(
      false,
    )
  })
})
