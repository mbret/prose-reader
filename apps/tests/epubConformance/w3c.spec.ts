import { expect } from "@playwright/test"
import { test } from "../tests/utils/test"
import { checks, testsPassedByRefusal } from "./checks"
import { openW3cBook } from "./openedBook"
import {
  isTestNotApplicable,
  isTestPassedIn,
  results,
  resultsOfDeprecatedTests,
} from "./results"
import { readW3cTests } from "./w3cBooks"

/**
 * The error that the script of a book throws by itself, by test id. The page
 * of `scr-support_iframe` lacks the element that its script writes in.
 */
const ERROR_OF_BOOK_BY_TEST_ID = new Map([
  ["scr-support_iframe", /textContent/],
])

test("the table has the result of each W3C test, and a check judges each one that applies", async () => {
  const tests = await readW3cTests()
  const getTestIds = (isDeprecated: boolean) =>
    tests
      .filter((test) => test.isDeprecated === isDeprecated)
      .map(({ id }) => id)

  expect(Object.keys(results).sort()).toEqual(getTestIds(false))
  expect(Object.keys(resultsOfDeprecatedTests).sort()).toEqual(getTestIds(true))
  expect(Object.keys(checks).sort()).toEqual(
    tests.map(({ id }) => id).filter((testId) => !isTestNotApplicable(testId)),
  )
})

for (const [testId, check] of Object.entries(checks)) {
  test(testId, async ({ page, browserName, uncaughtPageErrors }) => {
    const { opening, book } = await openW3cBook(page, testId)
    const isPassed =
      opening === "refused"
        ? testsPassedByRefusal.has(testId)
        : opening === "shown" && (await check(book))

    expect(
      isPassed,
      `whether ${testId} passes, which results.ts records (the book: ${opening})`,
    ).toBe(isTestPassedIn(testId, browserName))

    const errorOfBook = ERROR_OF_BOOK_BY_TEST_ID.get(testId)

    if (errorOfBook) {
      await expect
        .poll(() => uncaughtPageErrors.map(String))
        .toEqual([expect.stringMatching(errorOfBook)])
      uncaughtPageErrors.splice(0)
    }
  })
}
