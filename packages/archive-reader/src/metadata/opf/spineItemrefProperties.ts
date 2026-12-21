import { tokenizeXmlSpaceSeparatedList } from "../../utils/tokenizeXmlSpaceSeparatedList.ts"

export type OpfItemrefLayoutHints = {
  readonly renditionLayout?: `reflowable` | `pre-paginated`
  readonly renditionFlow?:
    | `scrolled-continuous`
    | `scrolled-doc`
    | `paginated`
    | `auto`
  readonly pageSpreadLeft?: true
  readonly pageSpreadRight?: true
}

type HintsByOverride = ReadonlyMap<string, OpfItemrefLayoutHints>

const HINTS_BY_LAYOUT_OVERRIDE: HintsByOverride = new Map([
  [`rendition:layout-reflowable`, { renditionLayout: `reflowable` }],
  [`rendition:layout-pre-paginated`, { renditionLayout: `pre-paginated` }],
])

const HINTS_BY_FLOW_OVERRIDE: HintsByOverride = new Map([
  [`rendition:flow-auto`, { renditionFlow: `auto` }],
  [`rendition:flow-paginated`, { renditionFlow: `paginated` }],
  [`rendition:flow-scrolled-doc`, { renditionFlow: `scrolled-doc` }],
  [
    `rendition:flow-scrolled-continuous`,
    { renditionFlow: `scrolled-continuous` },
  ],
])

const HINTS_BY_PAGE_SPREAD_OVERRIDE: HintsByOverride = new Map([
  [`page-spread-left`, { pageSpreadLeft: true }],
  [`page-spread-right`, { pageSpreadRight: true }],
  [`rendition:page-spread-left`, { pageSpreadLeft: true }],
  [`rendition:page-spread-right`, { pageSpreadRight: true }],
  [`rendition:page-spread-center`, {}],
])

const getHintsOfFirstOverride = (
  itemrefProperties: readonly string[],
  hintsByOverride: HintsByOverride,
) => {
  const firstOverride = itemrefProperties.find((property) =>
    hintsByOverride.has(property),
  )

  return firstOverride === undefined
    ? undefined
    : hintsByOverride.get(firstOverride)
}

/**
 * EPUB `itemref` `properties` attribute (space-separated tokens). When it
 * overrides one property more than once, only the first value counts.
 *
 * @see https://www.w3.org/TR/epub-33/#attrdef-properties
 * @see https://www.w3.org/TR/epub-rs-33/#confreq-rs-pkg-spine-override-first
 */
export const layoutHintsFromItemrefProperties = (
  properties: string | undefined,
): OpfItemrefLayoutHints => {
  const itemrefProperties = tokenizeXmlSpaceSeparatedList(properties)

  return {
    ...getHintsOfFirstOverride(itemrefProperties, HINTS_BY_LAYOUT_OVERRIDE),
    ...getHintsOfFirstOverride(itemrefProperties, HINTS_BY_FLOW_OVERRIDE),
    ...getHintsOfFirstOverride(
      itemrefProperties,
      HINTS_BY_PAGE_SPREAD_OVERRIDE,
    ),
  }
}
