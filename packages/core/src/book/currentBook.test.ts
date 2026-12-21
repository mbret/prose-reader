import { BehaviorSubject } from "rxjs"
import { describe, expect, it } from "vitest"
import { Context } from "../context/Context.ts"
import { Features } from "../features/Features.ts"
import { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import { createTestManifest } from "../tests/utils.ts"
import { Viewport } from "../viewport/Viewport.ts"
import { BookContext } from "./BookContext.ts"

const createReflowableBook = () =>
  new BookContext({
    manifest: createTestManifest({ renditionLayout: `reflowable` }),
  })

const createScrolledBook = () =>
  new BookContext({
    manifest: createTestManifest({
      renditionLayout: `reflowable`,
      renditionFlow: `scrolled-continuous`,
    }),
  })

/** A spread in landscape, the default of a pre-paginated book. */
const createPrePaginatedBook = () =>
  new BookContext({
    manifest: createTestManifest({ renditionLayout: `pre-paginated` }),
  })

const LANDSCAPE = { width: 1000, height: 500 }

/**
 * The parts of a reader that outlive a book read the book the reader shows
 * through a stream, and follow each change of it.
 */
const createPartsThatOutliveTheBook = (
  bookContext: BookContext | undefined,
) => {
  const bookContext$ = new BehaviorSubject(bookContext)
  const settings = new ReaderSettingsManager(
    { pageTurnAnimation: `slide` },
    bookContext$,
  )
  const features = new Features(bookContext$, settings)
  const viewport = new Viewport(new Context(), bookContext$, settings)

  return { bookContext$, settings, features, viewport }
}

describe(`Given the parts of a reader that outlive its book`, () => {
  it(`without a book, they compute their values from the settings alone`, () => {
    const { settings, features, viewport } =
      createPartsThatOutliveTheBook(undefined)

    expect(settings.values.computedPageTurnMode).toBe(`controlled`)
    expect(settings.values.computedPageTurnAnimation).toBe(`slide`)
    expect(features.value.supportedPageTurnMode).toEqual([
      `controlled`,
      `scrollable`,
    ])
    expect(viewport.wouldSpreadAt(LANDSCAPE)).toBe(false)
  })

  it(`the settings follow the book the reader shows`, () => {
    const { bookContext$, settings } = createPartsThatOutliveTheBook(
      createReflowableBook(),
    )
    const computedPageTurnModes: string[] = []

    settings.values$.subscribe(({ computedPageTurnMode }) =>
      computedPageTurnModes.push(computedPageTurnMode),
    )

    bookContext$.next(createScrolledBook())
    bookContext$.next(undefined)

    expect(computedPageTurnModes).toEqual([
      `controlled`,
      `scrollable`,
      `controlled`,
    ])
  })

  it(`the settings follow the vertical writing of the book shown, and only of that one`, () => {
    const previousBook = createReflowableBook()
    const { bookContext$, settings } =
      createPartsThatOutliveTheBook(previousBook)

    previousBook.update({ hasVerticalWriting: true })

    expect(settings.values.computedPageTurnAnimation).toBe(`none`)

    bookContext$.next(createReflowableBook())

    expect(settings.values.computedPageTurnAnimation).toBe(`slide`)

    previousBook.update({ hasVerticalWriting: false })
    previousBook.update({ hasVerticalWriting: true })

    expect(settings.values.computedPageTurnAnimation).toBe(`slide`)
  })

  it(`the features follow the book the reader shows`, () => {
    const { bookContext$, features } = createPartsThatOutliveTheBook(
      createReflowableBook(),
    )

    bookContext$.next(createScrolledBook())

    expect(features.value.supportedPageTurnMode).toEqual([`scrollable`])

    bookContext$.next(createReflowableBook())

    expect(features.value.supportedPageTurnMode).toEqual([
      `controlled`,
      `scrollable`,
    ])
  })

  it(`the viewport tells the spread of the book the reader shows`, () => {
    const { bookContext$, viewport } = createPartsThatOutliveTheBook(
      createPrePaginatedBook(),
    )

    expect(viewport.wouldSpreadAt(LANDSCAPE)).toBe(true)

    bookContext$.next(createScrolledBook())

    expect(viewport.wouldSpreadAt(LANDSCAPE)).toBe(false)
  })
})
