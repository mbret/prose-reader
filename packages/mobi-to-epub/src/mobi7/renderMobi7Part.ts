import { findTags, type MarkupTag, readAttributes } from "../markup.ts"
import {
  isPageBreakTag,
  mayHoldMobi7References,
  RESOURCE_ATTRIBUTES_BY_PRIORITY,
  readMobi7References,
} from "./markup.ts"

/**
 * Elements that keep their `width` and `height` attributes. On any other
 * element, Kindle reads `height` as the space above it and `width` as the
 * indent of its first line, which browsers do not know.
 */
const ELEMENTS_WITH_SIZE = new Set([
  "img",
  "table",
  "td",
  "th",
  "tr",
  "col",
  "colgroup",
  "video",
  "canvas",
  "iframe",
  "embed",
  "object",
])

const KINDLE_SIZE_ATTRIBUTE = /height|width/i
const CSS_LENGTH = /^-?(?:\d+\.?\d*|\.\d+)(?:em|ex|pt|px|pc|in|cm|mm|%)?$/i

/** Kindle writes lengths without a unit for pixels. */
const toCssLength = (value: string) => {
  const length = value.trim()

  if (!CSS_LENGTH.test(length)) return undefined

  return /\d$/.test(length) ? `${length}px` : length
}

const escapeAttributeValue = (value: string) => value.replaceAll('"', "&quot;")

const anchorFor = (target: number) => `<a id="filepos${target}"></a>`

/**
 * Rewrites one tag for the browser, or returns `undefined` to keep its
 * source as it is.
 */
const rewriteTag = (
  tag: MarkupTag,
  {
    id,
    hrefOfFilepos,
    pathOfResource,
  }: {
    id: string | undefined
    hrefOfFilepos: (filepos: number) => string
    pathOfResource: (index: number) => string | undefined
  },
) => {
  const source = tag.attributesSource
  const mayChange =
    id !== undefined ||
    mayHoldMobi7References(tag) ||
    (!ELEMENTS_WITH_SIZE.has(tag.name) && KINDLE_SIZE_ATTRIBUTE.test(source))

  if (!mayChange) return undefined

  const attributes = readAttributes(tag)
  const styles: string[] = []
  const { filepos, resourceIndex } = readMobi7References(attributes)

  if (attributes.has("filepos")) {
    attributes.delete("filepos")

    if (filepos !== undefined) attributes.set("href", hrefOfFilepos(filepos))
  }

  if (resourceIndex !== undefined) {
    for (const name of RESOURCE_ATTRIBUTES_BY_PRIORITY) attributes.delete(name)

    const path = pathOfResource(resourceIndex)

    if (path !== undefined) attributes.set("src", path)
  }

  if (!ELEMENTS_WITH_SIZE.has(tag.name)) {
    const height = toCssLength(attributes.get("height") ?? "")
    const width = toCssLength(attributes.get("width") ?? "")

    attributes.delete("height")
    attributes.delete("width")

    if (height !== undefined) styles.push(`margin-top: ${height}`)
    if (width !== undefined) {
      styles.push(`text-indent: ${width}`)
      // A negative indent hangs into the left margin: make room for it.
      if (width.startsWith("-")) styles.push(`margin-left: ${width.slice(1)}`)
    }
  }

  if (styles.length > 0) {
    const style = attributes.get("style")?.trim().replace(/;$/, "")

    attributes.set("style", [style, ...styles].filter(Boolean).join("; "))
  }

  if (id !== undefined) attributes.set("id", id)

  const serializedAttributes = [...attributes]
    .map(([name, value]) => ` ${name}="${escapeAttributeValue(value)}"`)
    .join("")
  const isSelfClosing = source.trimEnd().endsWith("/")

  return `<${tag.name}${serializedAttributes}${isSelfClosing ? " /" : ""}>`
}

/**
 * Renders the body of one part from its source: a binary string of the
 * decompressed text from `sourceStart`. Links become `href`s, images `src`s,
 * and each target of a link gets an `id`. The result is a binary string in
 * the encoding of the book.
 */
export const renderMobi7PartBody = ({
  source,
  sourceStart,
  targets,
  hrefOfFilepos,
  pathOfResource,
}: {
  source: string
  sourceStart: number
  /**
   * The targets inside the part, sorted, each once. A target at the end of
   * the source gets its anchor at the end.
   */
  targets: readonly number[]
  hrefOfFilepos: (filepos: number) => string
  pathOfResource: (index: number) => string | undefined
}) => {
  const output: string[] = []
  let targetIndex = 0
  let position = 0

  /** Copies text up to `end`, with an anchor at each target in it. */
  const copyText = (end: number) => {
    for (
      let target = targets[targetIndex];
      target !== undefined && target - sourceStart < end;
      target = targets[++targetIndex]
    ) {
      const targetPosition = Math.max(position, target - sourceStart)

      output.push(source.slice(position, targetPosition), anchorFor(target))
      position = targetPosition
    }

    output.push(source.slice(position, end))
    position = end
  }

  for (const tag of findTags(source)) {
    copyText(tag.start)

    const isTargetOnTag = targets[targetIndex] === sourceStart + tag.start
    const canTakeId =
      isTargetOnTag &&
      !tag.isEndTag &&
      tag.name !== "" &&
      !isPageBreakTag(tag) &&
      !readAttributes(tag).has("id")
    const id = canTakeId ? `filepos${targets[targetIndex]}` : undefined

    if (canTakeId) targetIndex++

    const isDropped = isPageBreakTag(tag) || (tag.isEndTag && tag.name === "br")

    if (!isDropped) {
      output.push(
        rewriteTag(tag, { id, hrefOfFilepos, pathOfResource }) ??
          source.slice(tag.start, tag.end),
      )
    }

    // Targets inside the tag, or on a tag that cannot take an id, follow it.
    for (
      let target = targets[targetIndex];
      target !== undefined && target - sourceStart < tag.end;
      target = targets[++targetIndex]
    ) {
      output.push(anchorFor(target))
    }

    position = tag.end
  }

  copyText(source.length)

  for (const target of targets.slice(targetIndex)) {
    output.push(anchorFor(target))
  }

  return output.join("")
}
