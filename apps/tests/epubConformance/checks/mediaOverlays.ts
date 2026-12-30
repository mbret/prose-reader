import { isTextOnScreen, turnPage } from "../screen"
import type { Checks } from "./check"

/** The other tests of the Media Overlays need a reader that plays them. */
export const mediaOverlaysChecks: Checks = {
  "mol-ignore": async ({ page }) => {
    await turnPage(page, "right")

    return isTextOnScreen(page, "Some years ago—never mind how long")
  },
}
