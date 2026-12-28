/**
 * What people and tools put between the digits of a number: spaces, dashes, the
 * minus sign, and the invisible characters that come with copied text.
 */
const SEPARATOR = "[\\s\\p{Pd}\\u2212\\p{Cf}]"

const SEPARATORS_PATTERN = new RegExp(`${SEPARATOR}+`, "gu")

/**
 * `ISBN`, `eISBN:`, `ISBN-13:` and the like, as written before the number. The
 * colon can be the full-width one of Chinese and Japanese text.
 */
const ISBN_LABEL_PATTERN = new RegExp(
  `^${SEPARATOR}*(?:e${SEPARATOR}*)?isbn(?:${SEPARATOR}*1[03](?!\\d))?(?:[:\\uff1a]|${SEPARATOR})*`,
  "iu",
)

const DIGITS_OR_ISBN_10_PATTERN = /^(?:\d+|\d{9}x)$/i

/** The value without the `ISBN` label it may start with. */
export const withoutIsbnLabel = (value: string): string =>
  value.replace(ISBN_LABEL_PATTERN, "")

/**
 * The number a value is, apart from the separators between its digits. Digits
 * inside a longer value, such as a UUID, can pass for an ISBN-10 or a GTIN that
 * the book never had.
 */
export const numberWrittenAlone = (value: string): string | undefined => {
  const number = value.replace(SEPARATORS_PATTERN, "")

  return DIGITS_OR_ISBN_10_PATTERN.test(number) ? number : undefined
}
