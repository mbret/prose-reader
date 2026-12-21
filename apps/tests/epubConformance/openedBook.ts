import type { Page } from "@playwright/test"
import { waitForSettled } from "../tests/utils/pagination"
import { getW3cBookName } from "./w3cBooks"

const TEST_APP_ORIGIN = "http://localhost:3333"

/** A W3C test book, in the reader that a check looks at. */
export type OpenedBook = {
  testId: string
  page: Page
  /** The urls out of the test app that the page asked for, so far. */
  externalRequests: string[]
}

/**
 * - `shown`: the reader shows the first page of the book.
 * - `refused`: the app says that the book cannot be opened.
 * - `stuck`: neither came.
 */
export type Opening = "shown" | "refused" | "stuck"

const TIME_TO_OPEN_MS = 15_000

const waitForOpening = async (page: Page): Promise<Opening> => {
  const refusal = page.locator("#app > [role=alert]")

  return Promise.race([
    waitForSettled(page).then(() => "shown" as const),
    refusal.waitFor().then(() => "refused" as const),
    page.waitForTimeout(TIME_TO_OPEN_MS).then(() => "stuck" as const),
  ])
}

/**
 * Opens the book of a W3C test. The page reaches no other host than the test
 * app's: a request to one is recorded and refused.
 */
export const openW3cBook = async (page: Page, testId: string) => {
  const externalRequests: string[] = []

  await page.context().route(
    ({ origin }) => origin !== TEST_APP_ORIGIN,
    (route) => {
      externalRequests.push(route.request().url())

      return route.abort()
    },
  )
  await page.goto(
    `${TEST_APP_ORIGIN}/epubConformance/index.html?book=${getW3cBookName(testId)}`,
  )

  return {
    opening: await waitForOpening(page),
    book: { testId, page, externalRequests } satisfies OpenedBook,
  }
}
