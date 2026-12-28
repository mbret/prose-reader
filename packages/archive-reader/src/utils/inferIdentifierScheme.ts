import type { KnownMetadataIdentifierScheme } from "../types/resolvedMetadata.ts"
import { booklandIsbn } from "./booklandIsbn.ts"
import { normalizeGtin } from "./normalizeGtin.ts"
import { parseUrn } from "./urn.ts"
import { canonicalUuid } from "./uuid.ts"
import { numberWrittenAlone, withoutIsbnLabel } from "./writtenNumber.ts"

/**
 * The schemes a value can announce by itself. Drawn from
 * {@link KnownMetadataIdentifierScheme} rather than restated, so renaming one
 * there fails to compile here.
 */
export type InferredIdentifierScheme = Extract<
  KnownMetadataIdentifierScheme,
  "ISBN" | "GTIN" | "UUID" | "URN" | "URL" | "Unknown"
>

const isIsbnWrittenAlone = (value: string): boolean =>
  booklandIsbn(numberWrittenAlone(withoutIsbnLabel(value))) !== undefined

/**
 * A `GTIN` answers for `ISBN` too, so a value whose digit groups hold an ISBN,
 * such as `2019-0441013593`, is not one.
 */
const isGtinWrittenAlone = (value: string): boolean =>
  normalizeGtin(numberWrittenAlone(value)) !== undefined &&
  booklandIsbn(value) === undefined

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
      return isIsbnWrittenAlone(urn.namespaceSpecificString) ? "ISBN" : "URN"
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
 * otherwise; a UUID, bare or in braces, is a `UUID`; a value that is only a
 * number is an `ISBN` when it is an ISBN-10 or a Bookland ISBN-13, with or
 * without an `ISBN` label, and a `GTIN` when it has the length of one; anything
 * else is `Unknown`, a number inside a longer value included.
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
  if (isIsbnWrittenAlone(trimmed)) return "ISBN"
  if (isGtinWrittenAlone(trimmed)) return "GTIN"

  return "Unknown"
}
