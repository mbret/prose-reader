import type { Page } from "@playwright/test"

/**
 * How far a notch, the system bars and rounded corners reach over each edge
 * of the screen, in pixels.
 */
export type SafeAreaInsets = {
  top: number
  right: number
  bottom: number
  left: number
}

/** Why a spec that emulates the safe area insets skips the other engines. */
export const SAFE_AREA_INSETS_EMULATION_SKIP_REASON =
  "Only Chromium can emulate the safe area insets of a screen."

/**
 * Makes the screen of the page report `insets` as its safe area insets, as a
 * phone does to a page that draws under its notch and its system bars, with
 * `viewport-fit=cover`. Only Chromium can: skip the other engines with
 * `SAFE_AREA_INSETS_EMULATION_SKIP_REASON`.
 */
export const emulateSafeAreaInsets = async (
  page: Page,
  insets: SafeAreaInsets,
) => {
  const session = await page.context().newCDPSession(page)

  await session.send("Emulation.setSafeAreaInsetsOverride", { insets })
}
