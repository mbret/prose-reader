import type { Kf8Position } from "../container/ncx.ts"
import {
  attributesStartOf,
  findAttributeSpan,
  findTags,
  readAttributes,
} from "../markup.ts"
import { epubIdOfKf8Element } from "./kf8Anchors.ts"

/**
 * The markup of a KF8 book, as binary strings. KF8 documents are XHTML with
 * an `aid` attribute on most elements, and links in `kindle:` URIs:
 * - `kindle:pos:fid:XXXX:off:YYYYYYYYYY`: a position in a document, as a
 *   fragment and an offset from where that fragment goes;
 * - `kindle:embed:XXXX?mime=…`: a resource record, counted from 1;
 * - `kindle:flow:XXXX?mime=…`: a flow, such as a stylesheet.
 *
 * The numbers are in base 32, with the digits 0-9 and A-V.
 */

const BASE_32_NUMBER = "[0-9A-Va-v]+"
const KINDLE_POSITION_URI = new RegExp(
  `kindle:pos:fid:(${BASE_32_NUMBER}):off:(${BASE_32_NUMBER})`,
  "g",
)
/** The `?mime=…` that may end a `kindle:embed` or `kindle:flow` URI. */
const MIME_PARAMETER = `(?:\\?mime=[^"'\\t\\n\\f\\r )]*)?`
const KINDLE_RESOURCE_URI = new RegExp(
  `kindle:(embed|flow):(${BASE_32_NUMBER})${MIME_PARAMETER}`,
  "g",
)

const parseBase32 = (value: string) => Number.parseInt(value, 32)

const KINDLE_FLOW_URI = new RegExp(
  `^kindle:flow:(${BASE_32_NUMBER})${MIME_PARAMETER}$`,
)

/** The flow index that a `kindle:flow` URI names, or `undefined` for another value. */
export const parseKindleFlowUri = (value: string) => {
  const flowIndex = KINDLE_FLOW_URI.exec(value)?.[1]

  return flowIndex === undefined ? undefined : parseBase32(flowIndex)
}

/**
 * Takes the `aid` attribute out of each tag. An element without an `id`
 * gets `aid-` and its `aid` as its id, so that links can land on it.
 */
const replaceAidAttributes = (source: string) => {
  const pieces: string[] = []
  let copiedUntil = 0

  for (const tag of findTags(source)) {
    if (tag.isEndTag || !/aid[\t\n\f\r ]*=/i.test(tag.attributesSource))
      continue

    const aidSpan = findAttributeSpan(tag, "aid")

    if (aidSpan === undefined) continue

    const attributes = readAttributes(tag)
    const idFromAid = attributes.has("id")
      ? undefined
      : epubIdOfKf8Element(attributes)
    const { attributesSource } = tag

    pieces.push(
      source.slice(copiedUntil, attributesStartOf(tag)),
      idFromAid === undefined
        ? attributesSource.slice(0, aidSpan.start).replace(/[\t\n\f\r ]+$/, "")
        : `${attributesSource.slice(0, aidSpan.start)}id="${idFromAid}"`,
      attributesSource.slice(aidSpan.end),
      ">",
    )
    copiedUntil = tag.end
  }

  pieces.push(source.slice(copiedUntil))

  return pieces.join("")
}

/**
 * Rewrites the markup of a KF8 document, stylesheet or SVG image for the
 * EPUB: each `kindle:` URI becomes the href of its file, and each `aid`
 * attribute goes, as {@link replaceAidAttributes} says. A URI whose resource
 * or flow is not in the EPUB stays as it is.
 */
export const renderKf8Markup = async (
  source: string,
  {
    hrefOfKf8Position,
    hrefOfResource,
    hrefOfFlow,
  }: {
    hrefOfKf8Position: (position: Kf8Position) => Promise<string>
    /** By resource index, counted from 1. */
    hrefOfResource: (resourceIndex: number) => string | undefined
    hrefOfFlow: (flowIndex: number) => string | undefined
  },
) => {
  const markup = replaceAidAttributes(source)
  const positionUris = new Map<string, Kf8Position>()

  for (const [uri, fragmentIndex = "", offset = ""] of markup.matchAll(
    KINDLE_POSITION_URI,
  )) {
    positionUris.set(uri, {
      fragmentIndex: parseBase32(fragmentIndex),
      offset: parseBase32(offset),
    })
  }

  const hrefByPositionUri = new Map(
    await Promise.all(
      Array.from(
        positionUris,
        async ([uri, position]): Promise<[string, string]> => [
          uri,
          await hrefOfKf8Position(position),
        ],
      ),
    ),
  )

  return markup
    .replace(KINDLE_POSITION_URI, (uri) => hrefByPositionUri.get(uri) ?? uri)
    .replace(
      KINDLE_RESOURCE_URI,
      (uri, kind, index) =>
        (kind === "embed"
          ? hrefOfResource(parseBase32(index))
          : hrefOfFlow(parseBase32(index))) ?? uri,
    )
}
