const NON_NEGATIVE_DECIMAL = /^\d+(\.\d+)?$/

/** `1` or `1.5`, after trimming; anything else is undefined. */
export const parseNonNegativeDecimal = (
  raw: string | undefined,
): number | undefined => {
  const trimmed = raw?.trim()

  if (trimmed === undefined || !NON_NEGATIVE_DECIMAL.test(trimmed)) {
    return undefined
  }

  const parsed = Number.parseFloat(trimmed)

  return Number.isFinite(parsed) ? parsed : undefined
}
