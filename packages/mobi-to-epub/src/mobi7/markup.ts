import type { MarkupTag } from "../markup.ts"

export const isPageBreakTag = (tag: MarkupTag) =>
  tag.name === "mbp:pagebreak" || tag.name === "pagebreak"

/** Reads a `filepos` or `recindex` value: a decimal number, often zero-padded. */
const parseRecordNumber = (value: string | undefined) => {
  if (value === undefined || !/^\s*\d+\s*$/.test(value)) return undefined

  return Number.parseInt(value, 10)
}

/** The attributes that name an image record, the preferred one first. */
export const RESOURCE_ATTRIBUTES_BY_PRIORITY = [
  "hirecindex",
  "recindex",
  "lorecindex",
]

const MOBI7_REFERENCE_ATTRIBUTE = /filepos|recindex/i

/**
 * Whether a tag may link to a `filepos` or show an image record. Attribute
 * names are case-insensitive in HTML.
 */
export const mayHoldMobi7References = (tag: MarkupTag) =>
  MOBI7_REFERENCE_ATTRIBUTE.test(tag.attributesSource)

/**
 * The `filepos` a tag links to and the image record it shows. The scan and
 * the rendering both read them here, so the EPUB holds the images that its
 * documents show.
 */
export const readMobi7References = (
  attributes: ReadonlyMap<string, string>,
) => ({
  filepos: parseRecordNumber(attributes.get("filepos")),
  resourceIndex: RESOURCE_ATTRIBUTES_BY_PRIORITY.map((name) =>
    parseRecordNumber(attributes.get(name)),
  ).find((index) => index !== undefined),
})
