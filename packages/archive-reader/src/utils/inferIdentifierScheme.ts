import type { KnownMetadataIdentifierScheme } from "../types/resolvedMetadata.ts"
import { booklandIsbn } from "./booklandIsbn.ts"
import { normalizeGtin } from "./normalizeGtin.ts"
import { withoutIsbnLabel } from "./normalizeIsbn.ts"
import { parseUrn } from "./urn.ts"
import { canonicalUuid } from "./uuid.ts"

/**
 * The schemes a value can announce by itself. Drawn from
 * {@link KnownMetadataIdentifierScheme} rather than restated, so renaming one
 * there fails to compile here.
 */
export type InferredIdentifierScheme = Extract<
  KnownMetadataIdentifierScheme,
  "ISBN" | "GTIN" | "UUID" | "URN" | "URL" | "Unknown"
>

const DIGIT_GROUP_SEPARATOR_PATTERN = /[\s\p{Pd}]/gu
const DIGITS_OR_ISBN_10_PATTERN = /^(?:\d+|\d{9}x)$/i

/**
 * The number a value is, apart from an `ISBN` label and the spaces or dashes
 * between its digits. Digits inside a longer value, such as a UUID, can pass
 * for an ISBN-10 or a GTIN that the book never had.
 */
const numberWrittenAlone = (value: string): string | undefined => {
  const number = withoutIsbnLabel(value).replace(
    DIGIT_GROUP_SEPARATOR_PATTERN,
    "",
  )

  return DIGITS_OR_ISBN_10_PATTERN.test(number) ? number : undefined
}

/**
 * The scheme a value written as a URN announces. The namespace it names
 * counts only when the rest is that namespace's value — an ISBN after
 * `urn:isbn:`, a UUID after `urn:uuid:` — and any other well-formed URN is a
 * `URN`. One that is not well-formed is `Unknown`.
 */
const urnScheme = (value: string): InferredIdentifierScheme => {
  const urn = parseUrn(value)

  if (urn === undefined) return "Unknown"

  switch (urn.namespaceIdentifier) {
    case "isbn":
      return booklandIsbn(numberWrittenAlone(urn.namespaceSpecificString)) !==
        undefined
        ? "ISBN"
        : "URN"
    case "uuid":
      return canonicalUuid(urn.namespaceSpecificString) !== undefined
        ? "UUID"
        : "URN"
    default:
      return "URN"
  }
}

/**
 * The scheme a value announces by its own syntax, for an identifier that
 * announced none: an absolute http(s) link is a `URL`; a URN is the scheme its
 * namespace names when it holds that namespace's value — `ISBN` for an ISBN
 * after `urn:isbn:`, `UUID` for a UUID after `urn:uuid:` — and a `URN`
 * otherwise; a UUID, bare or in braces, is a `UUID`; a value that is a
 * Bookland number and nothing else is an `ISBN`, one that is another
 * well-formed barcode a `GTIN`, and anything else is `Unknown`.
 *
 * This is what resolution believes about an untyped identifier, so a consumer
 * holding the container itself — one editing it in place — reads it from here
 * rather than restating it, and cannot disagree with `identifiers` about which
 * element carries which scheme.
 */
export const inferIdentifierScheme = (
  value: string,
): InferredIdentifierScheme => {
  const trimmed = value.trim()

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed)

      if (
        (url.protocol === "http:" || url.protocol === "https:") &&
        url.hostname.length > 0
      ) {
        return "URL"
      }
    } catch {
      // Continue with identifier-specific inference.
    }
  }

  if (/^urn:/i.test(trimmed)) return urnScheme(trimmed)

  if (canonicalUuid(trimmed) !== undefined) return "UUID"

  const number = numberWrittenAlone(trimmed)

  if (booklandIsbn(number) !== undefined) return "ISBN"
  if (normalizeGtin(number) !== undefined) return "GTIN"

  return "Unknown"
}
