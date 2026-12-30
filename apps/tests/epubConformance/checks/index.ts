import type { Checks } from "./check"
import { containerChecks } from "./container"
import { contentChecks } from "./content"
import { layoutChecks } from "./layout"
import { mediaOverlaysChecks } from "./mediaOverlays"
import { navigationChecks } from "./navigation"
import { packageChecks } from "./package"
import { prefixedCssChecks } from "./prefixedCss"
import { resourceChecks } from "./resources"
import { scriptingChecks } from "./scripting"

export const checks: Checks = {
  ...containerChecks,
  ...contentChecks,
  ...layoutChecks,
  ...mediaOverlaysChecks,
  ...navigationChecks,
  ...packageChecks,
  ...prefixedCssChecks,
  ...resourceChecks,
  ...scriptingChecks,
}

/** The tests that a reader passes when it says that it cannot open the book. */
export const testsPassedByRefusal = new Set([
  "ocf-zip-comp",
  "ocf-zip-mult",
  "pub-foreign_bad-fallback",
])
