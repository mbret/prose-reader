import {
  attributesSourceWithout,
  attributesStartOf,
  findAttributeSpan,
  findNextTag,
  findTags,
  type MarkupTag,
  readAttributes,
} from "../markup.ts"
import type { Kf8Flow } from "./kf8Layout.ts"
import { parseKindleFlowUri } from "./kf8Markup.ts"

const SVG_NAMESPACE_ATTRIBUTE = ' xmlns="http://www.w3.org/2000/svg"'

/** The attributes that links land on: an element's id, or its `aid`. */
const LINK_TARGET_ATTRIBUTES = ["id", "aid"]

/** How many bytes of a flow tell a stylesheet from an SVG image. */
const FLOW_START_LENGTH = 4096

/** The `<svg>` start tag of markup, or `undefined` when it has none. */
const findSvgStartTag = (markup: string) => {
  for (const tag of findTags(markup)) {
    if (!tag.isEndTag && tag.name === "svg") return tag
  }

  return undefined
}

/**
 * The flows of a KF8 book that are SVG images, by flow index. The other
 * flows are stylesheets. Reads the first bytes of each flow: an SVG image
 * starts with a tag, and a stylesheet does not, unless it starts with
 * `<!--`, which CSS allows. A flow that starts with a tag is read whole when
 * its first bytes end before its `<svg>` tag does.
 */
export const findKf8SvgFlows = async (
  /** The flows after the first, by flow index. */
  flows: ReadonlyMap<number, Kf8Flow>,
  /** Reads a range of the decompressed text as a binary string. */
  readBinaryText: (start: number, end: number) => Promise<string>,
): Promise<ReadonlyMap<number, Kf8Flow>> => {
  const flowKinds = await Promise.all(
    Array.from(flows, async ([flowIndex, flow]) => {
      const flowStartEnd = Math.min(flow.end, flow.start + FLOW_START_LENGTH)
      const flowStart = await readBinaryText(flow.start, flowStartEnd)
      const isSvg =
        flowStart.trimStart().startsWith("<") &&
        (findSvgStartTag(flowStart) !== undefined ||
          (flowStartEnd < flow.end &&
            findSvgStartTag(await readBinaryText(flow.start, flow.end)) !==
              undefined))

      return { flowIndex, flow, isSvg }
    }),
  )

  return new Map(
    flowKinds
      .filter(({ isSvg }) => isSvg)
      .map(({ flowIndex, flow }): [number, Kf8Flow] => [flowIndex, flow]),
  )
}

/** An `<img>` of KF8 markup that shows an SVG flow. */
type SvgFlowImage = { tag: MarkupTag; flowIndex: number; flow: Kf8Flow }

/**
 * The `<img>` tags of KF8 markup that stand for an `<svg>` element of one of
 * `svgFlows`, in source order. A KF8 writer, such as Calibre, moves each
 * `<svg>` element of a document to a flow, and puts in its place an `<img>`
 * with only that flow as its source, and the `aid` it gives every element.
 * An `<img>` with other attributes, such as `alt`, shows an SVG file of the
 * book as an image, and stays an image.
 */
export const findSvgFlowImages = (
  source: string,
  /** By flow index. */
  svgFlows: ReadonlyMap<number, Kf8Flow>,
) => {
  const images: SvgFlowImage[] = []

  for (const tag of findTags(source)) {
    if (tag.isEndTag || tag.name !== "img") continue

    const attributes = readAttributes(tag)

    if (
      [...attributes.keys()].some(
        (name) => name !== "src" && !LINK_TARGET_ATTRIBUTES.includes(name),
      )
    ) {
      continue
    }

    const flowIndex = parseKindleFlowUri(attributes.get("src") ?? "")
    const flow = flowIndex === undefined ? undefined : svgFlows.get(flowIndex)

    if (flowIndex !== undefined && flow !== undefined) {
      images.push({ tag, flowIndex, flow })
    }
  }

  return images
}

/**
 * The `<svg>` element of an SVG flow, from its start tag on, to put in place
 * of the `<img>` that shows it. Links land on the `<img>` by its id or its
 * `aid`, so the `<svg>` takes them in place of its own: a style or a `<use>`
 * that names the own id of the `<svg>` no longer finds it. The `<svg>` also
 * gets the SVG namespace when it does not declare one. `undefined` when the
 * flow has no `<svg>` tag.
 */
const svgElementInPlaceOf = (image: MarkupTag, svgFlow: string) => {
  const svgTag = findSvgStartTag(svgFlow)

  if (svgTag === undefined) return undefined

  const imageLinkTargetAttributes = LINK_TARGET_ATTRIBUTES.flatMap((name) => {
    const span = findAttributeSpan(image, name)

    return span === undefined
      ? []
      : [` ${image.attributesSource.slice(span.start, span.end)}`]
  })
  const keptAttributesSource =
    imageLinkTargetAttributes.length === 0
      ? svgTag.attributesSource
      : attributesSourceWithout(svgTag, LINK_TARGET_ATTRIBUTES)
  const addedAttributes = [
    ...imageLinkTargetAttributes,
    readAttributes(svgTag).has("xmlns") ? "" : SVG_NAMESPACE_ATTRIBUTE,
  ].join("")

  return `${svgFlow.slice(svgTag.start, attributesStartOf(svgTag))}${addedAttributes}${keptAttributesSource}>${svgFlow.slice(svgTag.end)}`
}

/** The position after `<img>`, and after its `</img>` when one follows. */
const imageElementEnd = (source: string, image: MarkupTag) => {
  const next = findNextTag(source, image.end)

  return next.kind === "tag" &&
    next.tag.isEndTag &&
    next.tag.name === "img" &&
    source.slice(image.end, next.tag.start).trim() === ""
    ? next.tag.end
    : image.end
}

/**
 * Puts each SVG flow that KF8 markup shows with an `<img>` in place of that
 * `<img>`. A browser loads no other file for an SVG shown with `<img>`, and
 * the SVG cannot use the fonts of the document: inside the document, its
 * images, fonts and links work. This gives a document back the `<svg>`
 * elements that the KF8 writer moved to flows.
 */
export const inlineSvgFlows = async (
  source: string,
  {
    svgFlows,
    readBinaryText,
  }: {
    /** By flow index. */
    svgFlows: ReadonlyMap<number, Kf8Flow>
    /** Reads a range of the decompressed text as a binary string. */
    readBinaryText: (start: number, end: number) => Promise<string>
  },
) => {
  const pieces: string[] = []
  let copiedUntil = 0

  for (const { tag, flow } of findSvgFlowImages(source, svgFlows)) {
    const svgElement = svgElementInPlaceOf(
      tag,
      await readBinaryText(flow.start, flow.end),
    )

    if (svgElement === undefined) continue

    pieces.push(source.slice(copiedUntil, tag.start), svgElement)
    copiedUntil = imageElementEnd(source, tag)
  }

  pieces.push(source.slice(copiedUntil))

  return pieces.join("")
}
