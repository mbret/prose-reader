import type { Page } from "@playwright/test"
import type { ReadingPosition } from "@prose-reader/core"
import { getReader, type SettingsSentIntoPage } from "./reader"

/**
 * The reader exists and its current result has settled. A navigation
 * withdraws the current result before the call that starts it returns, which
 * core's `settlement.test.ts` holds pagination to, so awaited on the line
 * after one, this waits for that navigation's own result.
 */
export const waitForSettled = async (page: Page) => {
  const reader = await getReader(page)

  await page.waitForFunction(
    (reader) => reader.pagination.state.isSettled,
    reader,
  )
}

/**
 * Waits for the current result to settle, and reads the pages it shows in the
 * same evaluation: a result read after its wait may already be withdrawn.
 */
export const readSettledPagination = async (page: Page) => {
  const reader = await getReader(page)
  const handle = await page.waitForFunction((reader) => {
    const { isSettled, begin, end } = reader.pagination.state

    if (!isSettled) return undefined

    return {
      spineItemIndex: begin.spineItemIndex,
      beginPageIndex: begin.pageIndexInSpineItem,
      endPageIndex: end.pageIndexInSpineItem,
      numberOfPages: begin.numberOfPagesInSpineItem,
      cfi: begin.cfi,
    }
  }, reader)
  const pagination = await handle.jsonValue()

  if (!pagination) throw new Error("no settled pagination result")

  return pagination
}

/**
 * Waits for the current result to settle, and reads the titles of the
 * chapters its begin edge is in, from the outermost to the innermost, in the
 * same evaluation.
 */
export const readSettledChapterTitles = async (page: Page) => {
  const reader = await getReader(page)
  const handle = await page.waitForFunction((reader) => {
    const { isSettled, begin } = reader.pagination.state

    if (!isSettled) return undefined

    const titles: string[] = []

    for (
      let chapterInfo = begin.chapterInfo;
      chapterInfo;
      chapterInfo = chapterInfo.subChapter
    ) {
      titles.push(chapterInfo.title)
    }

    return titles
  }, reader)
  const titles = await handle.jsonValue()

  if (!titles) throw new Error("no settled pagination result")

  return titles
}

/**
 * Waits for the current result to settle, and reads its begin edge, the
 * reading position, and where the navigation is in the begin edge's spine
 * item, all in the same evaluation, so the three describe one state.
 */
export const readSettledBeginWithReadingPosition = async (page: Page) => {
  const reader = await getReader(page)
  const handle = await page.waitForFunction((reader) => {
    const { isSettled, begin } = reader.pagination.state
    const readingPositions: ReadingPosition[] = []

    // Replays the current one, synchronously.
    reader.navigation.readingPosition$
      .subscribe((readingPosition) => {
        readingPositions.push(readingPosition)
      })
      .unsubscribe()

    const readingPosition = readingPositions[readingPositions.length - 1]

    if (!isSettled || !readingPosition) return undefined

    const { position } = reader.navigation.getNavigation()
    const { left, top } = reader.book.spine.getSpineItemSpineLayoutInfo(
      begin.spineItemIndex,
    )

    return {
      spineItemIndex: begin.spineItemIndex,
      pageIndex: begin.pageIndexInSpineItem,
      numberOfPagesInSpineItem: begin.numberOfPagesInSpineItem,
      cfi: begin.cfi,
      navigationPositionInSpineItem: {
        x: position.x - left,
        y: position.y - top,
      },
      readingPosition: {
        status: readingPosition.status,
        cfi: readingPosition.cfi,
        percentageEstimateOfBook: readingPosition.percentageEstimateOfBook,
      },
    }
  }, reader)
  const result = await handle.jsonValue()

  if (!result) throw new Error("no settled pagination result")

  return result
}

/**
 * The reader exists, its current result has settled, and the layout that
 * result was found on is still the current one.
 */
export const waitForSettledOnCurrentLayout = async (page: Page) => {
  const reader = await getReader(page)

  await page.waitForFunction(
    (reader) =>
      reader.pagination.state.isSettled && reader.book.spine.isLayoutCurrent(),
    reader,
  )
}

/**
 * Resizes the window and resolves once the reader has laid out for the new
 * size and its result has settled. Unlike a navigation, a resize reaches the
 * reader after the call that makes it has returned, so the result already on
 * screen is still settled on the line after it, and `waitForSettled` would
 * accept it.
 *
 * The wait is tied to the resize rather than to time or to the next
 * settlement: nothing is accepted until the reader lays out its viewport after
 * the window's resize event, and then only the first settled result after
 * that. A result that settles before the resize, or for an item loading in the
 * background, cannot satisfy it. A timeout says which of the two never came.
 *
 * Restoration is a navigation of its own that may still be landing, so assert
 * what it should show with a poll. When the resize changes what is on screen,
 * polling for the new result is tied to it already, and this is not needed.
 */
export const resizeAndSettle = async (
  page: Page,
  size: { width: number; height: number },
) => {
  const reader = await getReader(page)

  // Wrapped in an object, so that the handle comes back with the wait still
  // pending: a promise returned as is would be awaited before the resize.
  const pendingSettlement = await reader.evaluateHandle((reader) => {
    /**
     * Resolves on the first accepted value emitted after subscribing. A value
     * handed back during the subscribe call is a replay of the current state,
     * which predates the resize, so it is ignored.
     */
    const once = <T>(
      source: {
        subscribe: (next: (value: T) => void) => { unsubscribe: () => void }
      },
      accept: (value: T) => boolean,
      then: () => void,
    ) => {
      let replaying = true
      const subscription = source.subscribe((value) => {
        if (replaying || !accept(value)) return

        subscription.unsubscribe()
        then()
      })
      replaying = false
    }

    const settled = new Promise<void>((resolve, reject) => {
      let hasReacted = false
      const timer = setTimeout(
        () =>
          reject(
            new Error(
              hasReacted
                ? "no settled pagination result within 10s of the window resize"
                : "the reader did not react to the window resize within 10s",
            ),
          ),
        10_000,
      )
      const awaitSettledResult = () => {
        hasReacted = true
        once(
          reader.pagination.state$,
          (state) => state.isSettled,
          () => {
            clearTimeout(timer)
            resolve()
          },
        )
      }

      // The container observer is debounced, so the layout of the reader is
      // the first thing the reader does for the new size. Its request sends
      // the first item awaiting a layout back to the first one.
      window.addEventListener(
        "resize",
        () =>
          once(
            reader.book.spine.watch("firstItemIndexAwaitingLayout"),
            (firstItemIndexAwaitingLayout) =>
              firstItemIndexAwaitingLayout === 0,
            awaitSettledResult,
          ),
        { once: true },
      )
    })

    return { settled }
  })

  await page.setViewportSize(size)

  await pendingSettlement.evaluate(({ settled }) => settled)
}

/**
 * Lays the reader out, with `reader.layout()` or, given `settings`, by
 * updating them, and resolves once the result after that layout has settled:
 * the navigation, restored onto the new layout. Fails at once if the call
 * lays nothing out, as a settings update that requests no layout does.
 *
 * The spine announces a layout of the reader before the call returns, by
 * sending the first item awaiting a layout back to the first one, and the
 * layout ends the settled result at once, so the next settled result is the
 * one after it. Restoration can land where the navigation already was, so
 * nothing on screen tells when it happened: a layout that changes nothing is
 * one such case.
 */
export const layOutAndSettle = async (
  page: Page,
  {
    settings,
  }: {
    settings?: SettingsSentIntoPage
  } = {},
) => {
  const reader = await getReader(page)
  const hasRequestedLayout = await reader.evaluate((reader, settings) => {
    const firstItemIndexesAwaitingLayout: (number | undefined)[] = []
    const subscription = reader.book.spine
      .watch("firstItemIndexAwaitingLayout")
      .subscribe((firstItemIndexAwaitingLayout) => {
        firstItemIndexesAwaitingLayout.push(firstItemIndexAwaitingLayout)
      })

    if (settings) {
      reader.settings.update(settings)
    } else {
      reader.layout()
    }

    subscription.unsubscribe()

    // the value it had before the call comes first
    return firstItemIndexesAwaitingLayout.slice(1).includes(0)
  }, settings)

  if (!hasRequestedLayout) {
    throw new Error(
      settings
        ? `the update of ${JSON.stringify(settings)} requested no layout`
        : "reader.layout() requested no layout",
    )
  }

  await waitForSettled(page)
}
