import { firstValueFrom, timeout } from "rxjs"
import { describe, expect, it } from "vitest"
import {
  createTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  setTestViewport,
  settledOn,
} from "../../tests/readerHarness.ts"
import { CONTAINER_HTML_PREFIX } from "./createPlaceholderPages.ts"

installReaderTestEnvironment()

describe("Given the placeholder of a spine item", () => {
  it("is at most as wide as the viewport that the item is laid out for", async () => {
    const reader = createTestReader()

    mountTestReader(reader)
    await settledOn(reader)

    const maxWidthOfPlaceholder = () =>
      reader.book.spineItemsManager
        .get(0)
        ?.containerElement.querySelector<HTMLElement>(
          `.${CONTAINER_HTML_PREFIX}`,
        )?.style.maxWidth

    expect(maxWidthOfPlaceholder()).toBe("100px")

    setTestViewport({ width: 120, height: 200 })
    reader.layout()
    await firstValueFrom(reader.layout$.pipe(timeout(2000)))

    expect(maxWidthOfPlaceholder()).toBe("120px")
  })
})
