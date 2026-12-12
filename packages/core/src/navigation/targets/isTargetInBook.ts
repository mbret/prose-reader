import type { CfiManager } from "../../cfi/index.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import type { NavigationTarget } from "../types.ts"

/**
 * Whether a target names a place in the book. A position always does, once
 * clamped to it. Every other target names a spine item, which the book has to
 * have; a cfi that can't be read names nothing at all.
 */
export const isTargetInBook = (
  target: NavigationTarget,
  {
    cfi,
    spineItemsManager,
  }: { cfi: CfiManager; spineItemsManager: SpineItemsManager },
): boolean => {
  switch (target.type) {
    case "position":
      return true
    case "spineItem":
      return spineItemsManager.get(target.value) !== undefined
    case "cfi":
      return (
        spineItemsManager.get(cfi.parseCfi(target.value)?.itemIndex) !==
        undefined
      )
    case "selector":
      return spineItemsManager.get(target.value.spineItem) !== undefined
  }
}
