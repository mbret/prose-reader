import type { ResolvedCollection } from "../types/resolvedMetadata.ts"
import { omitUndefined } from "./omitUndefined.ts"
import { parseNonNegativeDecimal } from "./parseNonNegativeDecimal.ts"

/** A collection position a source states as text: the text, and its number. */
export const collectionPosition = (
  raw: string | undefined,
): Pick<ResolvedCollection, "position" | "positionLabel"> => {
  const positionLabel = raw?.trim()

  if (positionLabel === undefined || positionLabel.length === 0) return {}

  return omitUndefined({
    position: parseNonNegativeDecimal(positionLabel),
    positionLabel,
  })
}
