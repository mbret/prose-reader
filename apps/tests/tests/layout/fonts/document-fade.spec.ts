import { expect } from "@playwright/test"
import { locateSpineItemFrame } from "../../utils"
import { test } from "../../utils/test"

const url = "http://localhost:3333/tests/layout/fonts/index.html"

for (const documentFade of [true, false]) {
  test(`a ready chapter respects reduced motion when its fade is ${documentFade ? "on" : "off"}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(documentFade ? `${url}?documentFade` : url)

    const chapter = await locateSpineItemFrame(page, 0)

    await expect(chapter).toHaveCSS("transition-duration", "0s")
    await expect(chapter).toHaveCSS("opacity", "1")

    await page.emulateMedia({ reducedMotion: "no-preference" })
    await expect(chapter).toHaveCSS(
      "transition-duration",
      documentFade ? "0.8s" : "0s",
    )
    if (documentFade)
      await expect(chapter).toHaveCSS("transition-property", "opacity")
  })
}
