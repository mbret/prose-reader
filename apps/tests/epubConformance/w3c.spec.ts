import { expect } from "@playwright/test"
import { test } from "../tests/utils/test"
import { checks, testsPassedByRefusal } from "./checks"
import { openW3cBook } from "./openedBook"
import { isTestNotApplicable, isTestPassedIn, results } from "./results"
import { readW3cTestIds } from "./w3cBooks"

/** The books whose own script throws, because their page lacks an element. */
const TESTS_WHOSE_BOOK_THROWS = ["scr-support_iframe"]

test("the table has the result of each W3C test, and a check judges each one that applies", async () => {
  const testIds = await readW3cTestIds()

  expect(Object.keys(results).sort()).toEqual(testIds)
  expect(Object.keys(checks).sort()).toEqual(
    testIds.filter((testId) => !isTestNotApplicable(testId)),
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

    if (TESTS_WHOSE_BOOK_THROWS.includes(testId)) uncaughtPageErrors.splice(0)
  })
}
