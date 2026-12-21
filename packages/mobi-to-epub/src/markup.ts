/**
 * A tolerant reader of the tags of MOBI markup. It works on a binary string,
 * one character per byte of the decompressed text, so that a position in the
 * string is a byte offset in the text and the bytes of any encoding pass
 * through unchanged. MOBI 7 markup is HTML written by a few tools, often not
 * well formed; KF8 markup is XHTML split in pieces. This finds tags, it does
 * not build a tree.
 *
 * Whitespace is the ASCII whitespace of HTML: tab, line feed, form feed,
 * carriage return and space. `\s` also matches the byte 0xA0, which is part
 * of many UTF-8 characters, such as `à`.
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
const TAG_NAME = /[a-zA-Z][^\t\n\f\r />]*/y

/** The position after the `>` of a tag, or -1 when it is not before `limit`. */
const findTagEnd = (source: string, from: number, limit: number) => {
  for (let index = from; index < limit; index++) {
    const character = source[index]

    if (character === ">") return index + 1

    if (character === "=") {
      let valueStart = index + 1

      while (/[\t\n\f\r ]/.test(source[valueStart] ?? "")) valueStart++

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
 * not end within {@link MAX_TAG_LENGTH}, is text. Every reader of the markup
 * finds tags here, so that a scan of the text and the rendering of one part
 * find the same tags.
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

const ATTRIBUTE =
  /([^\t\n\f\r =/>"']+)(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"([^"]*)"|'([^']*)'|([^\t\n\f\r >]*)))?/g

/** Each attribute of a tag, in source order, with where it is in `attributesSource`. */
function* readAttributeSpans(tag: MarkupTag) {
  for (const match of tag.attributesSource.matchAll(ATTRIBUTE)) {
    const name = match[1]?.toLowerCase()

    if (name === undefined) continue

    yield {
      name,
      value: match[2] ?? match[3] ?? match[4] ?? "",
      start: match.index,
      end: match.index + match[0].length,
    }
  }
}

/** The attributes of a tag, by lower-case name, in source order. The first of two with the same name counts. */
export const readAttributes = (tag: MarkupTag) => {
  const attributes = new Map<string, string>()

  for (const { name, value } of readAttributeSpans(tag)) {
    if (!attributes.has(name)) attributes.set(name, value)
  }

  return attributes
}

/**
 * Where the attribute `name`, in lower case, is in `tag.attributesSource`,
 * or `undefined` when the tag does not have it. The first of two with the
 * same name counts, as in {@link readAttributes}.
 */
export const findAttributeSpan = (tag: MarkupTag, name: string) => {
  for (const span of readAttributeSpans(tag)) {
    if (span.name === name) return span
  }

  return undefined
}

/** Where `tag.attributesSource` starts in the source of the tag. */
export const attributesStartOf = (tag: MarkupTag) =>
  tag.end - 1 - tag.attributesSource.length

/**
 * `tag.attributesSource` without the attributes whose lower-case names are
 * in `names`.
 */
export const attributesSourceWithout = (
  tag: MarkupTag,
  names: readonly string[],
) => {
  const pieces: string[] = []
  let copiedUntil = 0

  for (const span of readAttributeSpans(tag)) {
    if (!names.includes(span.name)) continue

    // The space before the attribute goes with it.
    pieces.push(
      tag.attributesSource
        .slice(copiedUntil, span.start)
        .replace(/[\t\n\f\r ]+$/, ""),
    )
    copiedUntil = span.end
  }

  pieces.push(tag.attributesSource.slice(copiedUntil))

  return pieces.join("")
}
