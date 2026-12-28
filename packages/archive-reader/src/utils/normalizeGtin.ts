import { withoutIsbnLabel } from "./writtenNumber.ts"

const GTIN_LENGTHS = new Set([8, 12, 13, 14])

/**
 * Normalize a raw GTIN / EAN / UPC string to digits only when the length
 * matches a GS1 GTIN family size (8, 12, 13, or 14). The 10 or 13 of a leading
 * `ISBN-10` / `ISBN-13` label is not counted. Does not verify check digits.
 */
export const normalizeGtin = (
  raw: string | number | undefined | null,
): string | undefined => {
  if (raw === undefined || raw === null) return undefined

  const digits = withoutIsbnLabel(String(raw)).replace(/\D/g, "")
  if (digits.length === 0 || !GTIN_LENGTHS.has(digits.length)) return undefined

  return digits
}
