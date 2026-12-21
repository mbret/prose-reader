/**
 * A tolerant reader of the tags of MOBI 7 markup. It works on a binary
 * string, one character per byte of the decompressed text, so that a
 * position in the string is a `filepos` and the bytes of any encoding pass
 * through unchanged. MOBI 7 markup is HTML written by a few tools, often not
 * well formed: this finds tags, it does not build a tree.
 */

export type MarkupTag = {
  /** Position of the `<`. */
  start: number
  /** Position after the `>`. */
  end: number
  isEndTag: boolean
  /** Lower case. Empty for a comment, a doctype or a processing instruction. */
  name: string
  /** The source between the name and the `>`. */
  attributesSource: string
}

type FindTagResult =
  | { kind: "tag"; tag: MarkupTag }
  /**
   * A tag starts at `start` but the source ends before its `>`. With more
   * source, it may end.
   */
  | { kind: "incomplete"; start: number }
  | { kind: "none" }

/** A tag that does not end within this length is not a tag: its `<` is text. */
const MAX_TAG_LENGTH = 0x10000
const TAG_NAME = /[a-zA-Z][^\s/>]*/y

/** The position after the `>` of a tag, or -1 when it is not before `limit`. */
const findTagEnd = (source: string, from: number, limit: number) => {
  for (let index = from; index < limit; index++) {
    const character = source[index]

    if (character === ">") return index + 1

    if (character === "=") {
      let valueStart = index + 1

      while (/\s/.test(source[valueStart] ?? "")) valueStart++

      const quote = source[valueStart]

      if (quote === '"' || quote === "'") {
        const valueEnd = source.indexOf(quote, valueStart + 1)

        if (valueEnd === -1 || valueEnd >= limit) return -1

        index = valueEnd
      }
    }
  }

  return -1
}

/**
 * Finds the next tag from `from`. A `<` that opens no tag, or whose tag does
 * not end within {@link MAX_TAG_LENGTH}, is text. The scan of the whole text
 * and the rendering of one part both read tags here, so that they find the
 * same tags.
 */
export const findNextTag = (source: string, from: number): FindTagResult => {
  for (
    let start = source.indexOf("<", from);
    start !== -1;
    start = source.indexOf("<", start + 1)
  ) {
    const limit = Math.min(source.length, start + MAX_TAG_LENGTH)
    const isCutBySourceEnd = limit === source.length

    if (source.startsWith("<!--", start)) {
      const commentEnd = source.indexOf("-->", start + 4)

      if (commentEnd === -1 || commentEnd + 3 > limit) {
        if (isCutBySourceEnd) return { kind: "incomplete", start }

        continue
      }

      return {
        kind: "tag",
        tag: {
          start,
          end: commentEnd + 3,
          isEndTag: false,
          name: "",
          attributesSource: "",
        },
      }
    }

    const isEndTag = source[start + 1] === "/"
    const nameStart = start + (isEndTag ? 2 : 1)
    const characterAfterTagOpen = source[nameStart]

    if (characterAfterTagOpen === undefined)
      return { kind: "incomplete", start }

    const isDeclaration =
      !isEndTag &&
      (characterAfterTagOpen === "!" || characterAfterTagOpen === "?")

    TAG_NAME.lastIndex = nameStart
    const name = isDeclaration ? undefined : TAG_NAME.exec(source)?.[0]

    // A `<` that opens no tag is text.
    if (!isDeclaration && name === undefined) continue

    const end = findTagEnd(source, nameStart, limit)

    if (end === -1) {
      if (isCutBySourceEnd) return { kind: "incomplete", start }

      continue
    }

    const nameEnd = nameStart + (name?.length ?? 0)

    return {
      kind: "tag",
      tag: {
        start,
        end,
        isEndTag,
        name: name?.toLowerCase() ?? "",
        attributesSource:
          name === undefined ? "" : source.slice(nameEnd, end - 1),
      },
    }
  }

  return { kind: "none" }
}

/**
 * The tags of a whole source, such as one part, in order. The source does not
 * continue, so a tag cut by its end is text.
 */
export function* findTags(source: string) {
  let position = 0

  while (true) {
    const found = findNextTag(source, position)

    if (found.kind === "none") return

    if (found.kind === "incomplete") {
      position = found.start + 1
      continue
    }

    yield found.tag
    position = found.tag.end
  }
}

const ATTRIBUTE = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/g

/** The attributes of a tag, by lower-case name, in source order. */
export const readAttributes = (tag: MarkupTag) => {
  const attributes = new Map<string, string>()

  for (const match of tag.attributesSource.matchAll(ATTRIBUTE)) {
    const name = match[1]?.toLowerCase()

    if (name === undefined || attributes.has(name)) continue

    attributes.set(name, match[2] ?? match[3] ?? match[4] ?? "")
  }

  return attributes
}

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
