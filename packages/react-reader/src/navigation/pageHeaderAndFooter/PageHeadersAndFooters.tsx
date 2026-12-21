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
  type PageHeaderTitle,
} from "./getPageHeadersAndFooters.ts"

const ANIMATION_NAME_IN_OUT = { _open: "fade-in", _closed: "fade-out" }

type ReactReaderReader = NonNullable<ReturnType<typeof useReader>>

/**
 * The headers and footers of the pages the view shows, in the color of the
 * book's text. A book that scrolls has no page to frame, so it has none.
 * `getPageMargins` gives the margin settings and the safe area insets, which
 * the text takes at the next layout. The lines read them again at each
 * layout, so they end where the text is, even when the pagination stays the
 * same.
 */
const observePageHeadersAndFooters = (reader: ReactReaderReader) =>
  combineLatest([
    reader.pagination.state$,
    reader.settings.watch([`computedPageTurnMode`, `theme`]),
    reader.layout$.pipe(startWith(undefined)),
  ]).pipe(
    map(([pagination, { computedPageTurnMode, theme }]) => {
      if (computedPageTurnMode === `scrollable`) return undefined

      const { title, titleDirection = `auto` } = reader.context.manifest

      const pages = getPageHeadersAndFooters({
        pagination,
        bookTitle: { text: title, direction: titleDirection },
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
  direction,
}: {
  children: ReactNode
  side: "top" | "bottom"
  margins: PageMargins
  direction?: PageHeaderTitle["direction"]
}) => (
  <Flex
    position="absolute"
    left={0}
    right={0}
    top={side === "top" ? `${margins.safeAreaInsets.top}px` : undefined}
    bottom={
      side === "bottom" ? `${margins.safeAreaInsets.bottom}px` : undefined
    }
    height={`${getMarginOutsideSafeArea(margins, side)}px`}
    pl={`${margins.left}px`}
    pr={`${margins.right}px`}
    alignItems="center"
    justifyContent="center"
  >
    <Text
      fontSize="xs"
      letterSpacing="0.02em"
      opacity={0.6}
      truncate
      dir={direction}
    >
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
          <MarginLine
            side="top"
            margins={page.margins}
            direction={page.header.direction}
          >
            {page.header.text}
          </MarginLine>
        )}
        {page?.footer && (
          <MarginLine side="bottom" margins={page.margins}>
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
