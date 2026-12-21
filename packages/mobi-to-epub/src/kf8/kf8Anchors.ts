import { findTags, readAttributes } from "../markup.ts"

/** An `aid` value that can be part of an id. */
const AID_VALUE = /^[0-9A-Za-z]+$/
/** An id that a link can name without escaping. */
const LINKABLE_ID = /^[^\t\n\f\r "'<>&]+$/

/**
 * The id that an element of a KF8 document has in the EPUB: its own `id`,
 * else `aid-` and its `aid`. `undefined` when it has neither.
 */
export const epubIdOfKf8Element = (attributes: ReadonlyMap<string, string>) => {
  const id = attributes.get("id")

  if (id !== undefined) return id

  const aid = attributes.get("aid")

  return aid !== undefined && AID_VALUE.test(aid) ? `aid-${aid}` : undefined
}

/** An element that a link can land on: where its tag starts, and its id in the EPUB. */
export type Kf8Anchor = { offset: number; id: string }

/**
 * The elements of KF8 markup that a link can land on, in source order. The
 * elements before `<body>` are left out: a link never lands in the head.
 */
export const findKf8Anchors = (source: string) => {
  let anchors: Kf8Anchor[] = []

  for (const tag of findTags(source)) {
    if (tag.isEndTag || tag.name === "") continue

    if (tag.name === "body") anchors = []

    if (!/id[\t\n\f\r ]*=/i.test(tag.attributesSource)) continue

    const id = epubIdOfKf8Element(readAttributes(tag))

    if (id !== undefined && LINKABLE_ID.test(id)) {
      anchors.push({ offset: tag.start, id })
    }
  }

  return anchors
}

/**
 * The id of the element that a link to `offset` lands on: the last anchor
 * that starts at or before `offset`. A position inside a tag lands on that
 * tag.
 */
export const findKf8AnchorIdAtOrBefore = (
  anchors: readonly Kf8Anchor[],
  offset: number,
) => anchors.findLast((anchor) => anchor.offset <= offset)?.id
