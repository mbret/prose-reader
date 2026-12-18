import { Box, Flex, Presence, Text } from "@chakra-ui/react"
import { getThemeForegroundColor, type PageMargins } from "@prose-reader/core"
import { memo, type ReactNode } from "react"
import { useObserve } from "reactjrx"
import { combineLatest, map, NEVER, startWith } from "rxjs"
import { useReaderViewContext } from "../../context/ReaderViewContext.ts"
import { useReader } from "../../context/useReader.ts"
import { FloatingProgress } from "../FloatingProgress.tsx"
import {
  getMarginOutsideSafeArea,
  getPageHeadersAndFooters,
  type PageHeadersAndFooters as PageHeadersAndFootersOfView,
} from "./getPageHeadersAndFooters.ts"

const ANIMATION_NAME_IN_OUT = { _open: "fade-in", _closed: "fade-out" }

type ReactReaderReader = NonNullable<ReturnType<typeof useReader>>

/**
 * The headers and footers of the pages the view shows, in the color of the
 * book's text. A book that scrolls has no page to frame, so it has none. The
 * page margins change only with a layout, so they are read again on each.
 */
const observePageHeadersAndFooters = (reader: ReactReaderReader) =>
  combineLatest([
    reader.pagination.state$,
    reader.settings.watch([`computedPageTurnMode`, `theme`]),
    reader.layout$.pipe(startWith(undefined)),
  ]).pipe(
    map(([pagination, { computedPageTurnMode, theme }]) => {
      if (computedPageTurnMode === `scrollable`) return undefined

      const pages = getPageHeadersAndFooters({
        pagination,
        bookTitle: reader.context.manifest.title,
        isRightToLeft: reader.context.isRTL(),
        getPageMarginsOfEdge: ({ spineItemIndex }) => {
          const spineItem =
            spineItemIndex === undefined
              ? undefined
              : reader.spineItemsManager.get(spineItemIndex)

          return spineItem ? reader.getPageMargins(spineItem) : undefined
        },
      })

      return pages.some(Boolean)
        ? { pages, color: getThemeForegroundColor(theme) }
        : undefined
    }),
  )

/**
 * A line in the top or bottom margin of a page, past the part of the margin
 * that keeps the text clear of a notch or the system bars.
 */
const MarginLine = ({
  children,
  side,
  margins,
}: {
  children: ReactNode
  side: "top" | "bottom"
  margins: PageMargins
}) => (
  <Flex
    position="absolute"
    left={0}
    right={0}
    {...{ [side]: `${margins.safeAreaInsets[side]}px` }}
    height={`${getMarginOutsideSafeArea(margins, side)}px`}
    pl={`${margins.left}px`}
    pr={`${margins.right}px`}
    alignItems="center"
    justifyContent="center"
  >
    <Text fontSize="xs" letterSpacing="0.02em" opacity={0.6} truncate>
      {children}
    </Text>
  </Flex>
)

const PageHeadersAndFootersLines = ({
  pages,
  color,
}: {
  pages: PageHeadersAndFootersOfView
  color: string
}) => (
  <Flex position="absolute" inset={0} color={color}>
    {pages.map((page, index) => (
      <Box
        // The pages of a view keep their place from left to right.
        key={index}
        position="relative"
        flex={1}
        minWidth={0}
      >
        {page?.header && (
          <MarginLine side="top" {...page}>
            {page.header}
          </MarginLine>
        )}
        {page?.footer && (
          <MarginLine side="bottom" {...page}>
            {page.footer}
          </MarginLine>
        )}
      </Box>
    ))}
  </Flex>
)

/**
 * Frames each page of reflowable text as a printed book does: a header above
 * the text, with the chapter or the book title, and a footer below it, with
 * the pages left in the chapter and the progress in the book. They sit in the
 * page margins, on pages whose margins can hold them. Elsewhere, and when the
 * app turns them off, the progress floats in a corner instead.
 */
export const PageHeadersAndFooters = memo(function PageHeadersAndFooters() {
  const reader = useReader()
  const { enablePageHeaderAndFooter, quickMenuOpen } = useReaderViewContext()
  const { data: pageHeadersAndFooters } = useObserve(
    () =>
      reader && enablePageHeaderAndFooter
        ? observePageHeadersAndFooters(reader)
        : NEVER,
    [reader, enablePageHeaderAndFooter],
  )

  if (!enablePageHeaderAndFooter || !pageHeadersAndFooters) {
    return <FloatingProgress />
  }

  return (
    <Presence
      present={!quickMenuOpen}
      animationName={ANIMATION_NAME_IN_OUT}
      animationDuration="moderate"
      position="absolute"
      inset={0}
      pointerEvents="none"
      aria-hidden
    >
      <PageHeadersAndFootersLines {...pageHeadersAndFooters} />
    </Presence>
  )
})
