import { Box, Collapsible, HStack, IconButton, Stack } from "@chakra-ui/react"
import { memo, useEffect, useRef, useState } from "react"
import { BiFontSize } from "react-icons/bi"
import { BsBookmarks } from "react-icons/bs"
import {
  LuChevronDown,
  LuCircleHelp,
  LuColumns2,
  LuGalleryHorizontal,
  LuNotebookPen,
  LuPalette,
  LuSearch,
  LuTableOfContents,
  LuZoomIn,
  LuZoomOut,
} from "react-icons/lu"
import { MdOutlineFitScreen } from "react-icons/md"
import { RiGalleryView2 } from "react-icons/ri"
import {
  RxDoubleArrowDown,
  RxDoubleArrowLeft,
  RxDoubleArrowRight,
  RxDoubleArrowUp,
} from "react-icons/rx"
import { useObserve } from "reactjrx"
import { map } from "rxjs"
import { AudioControlsSection } from "../audio/AudioControlsSection.tsx"
import { useHasVisibleAudioTracks } from "../audio/useHasVisibleAudioTracks.ts"
import {
  type ReaderViewProps,
  useReaderViewContext,
} from "../context/ReaderViewContext.ts"
import {
  hasAnnotationsEnhancer,
  hasGalleryEnhancer,
  hasRefitEnhancer,
  hasSearchEnhancer,
  useReader,
} from "../context/useReader.ts"
import { useReaderContextValue } from "../context/useReaderContext.ts"
import { PaginationInfoSection } from "./PaginationInfoSection.tsx"
import { QuickBar } from "./QuickBar.tsx"
import { Scrubber } from "./Scrubber.tsx"
import { useIsShortLandscapeViewport } from "./useIsShortLandscapeViewport.ts"

export const BottomBar = memo(
  ({
    open,
    onItemClick,
  }: {
    open: boolean
    onItemClick: NonNullable<ReaderViewProps["onItemClick"]>
  }) => {
    const boxRef = useRef<HTMLDivElement>(null)
    const reader = useReader()
    const { quickMenuBottomBarBoundingBoxSignal } = useReaderContextValue([
      "quickMenuBottomBarBoundingBoxSignal",
    ])
    const { onFontSizeMenuOpenChange, onRefitMenuOpenChange } =
      useReaderViewContext()
    const { data: navigation } = useObserve(
      () => reader?.navigation.state$,
      [reader],
    )
    const { data: settings } = useObserve(
      () => reader?.settings.values$,
      [reader],
    )
    const { data: zoomState } = useObserve(
      () =>
        reader?.zoom.state$.pipe(
          map((state) =>
            state.currentScale > 1
              ? "in"
              : state.currentScale < 1
                ? "out"
                : undefined,
          ),
        ),
      [reader],
    )
    const isZoomingIn = zoomState === "in"
    const isZoomingOut = zoomState === "out"
    const isScrollingMode = settings?.computedPageTurnMode === "scrollable"
    const isVerticalDirection =
      settings?.computedPageTurnDirection === "vertical"
    const hasAudioControls = useHasVisibleAudioTracks()
    const [isExtraOpen, setIsExtraOpen] = useState(true)
    const isShortLandscapeViewport = useIsShortLandscapeViewport()
    const iconButtonSize = isShortLandscapeViewport ? "md" : "lg"

    useEffect(() => {
      if (!boxRef.current) return

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          quickMenuBottomBarBoundingBoxSignal.update(entry)
        }
      })

      resizeObserver.observe(boxRef.current)

      return () => {
        resizeObserver.disconnect()
      }
    }, [quickMenuBottomBarBoundingBoxSignal])

    return (
      <QuickBar
        present={open}
        position="bottom"
        display="flex"
        flexDirection="column"
        overflow="auto"
        pt={isShortLandscapeViewport ? 2 : 4}
        pb={isShortLandscapeViewport ? 2 : 8}
        px={0}
        ref={boxRef}
        gap={isShortLandscapeViewport ? 1 : 4}
      >
        {hasAudioControls && (
          <HStack px={4} justifyContent="center" width="100%">
            <AudioControlsSection maxW={400} />
          </HStack>
        )}
        <HStack
          flex={1}
          alignSelf="stretch"
          alignItems="center"
          justifyContent="center"
          maxWidth="100%"
          px={4}
        >
          <IconButton
            aria-label="left"
            size={iconButtonSize}
            variant="ghost"
            flexShrink={0}
            onClick={() => reader?.navigation.goToLeftOrTopSpineItem()}
            disabled={
              !navigation?.canGoLeftSpineItem && !navigation?.canGoTopSpineItem
            }
          >
            {isVerticalDirection ? <RxDoubleArrowUp /> : <RxDoubleArrowLeft />}
          </IconButton>
          <Stack
            flex={1}
            minW={0}
            maxW={400}
            gap={isShortLandscapeViewport ? 1 : 2}
            alignItems="center"
            overflow="auto"
            px={4}
          >
            <PaginationInfoSection />
            {/* Note: scrubber takes same space whether it's visible or not. This is to prevent
            jumping of items up and down between chapters. */}
            <Scrubber
              style={{
                width: "100%",
                maxWidth: "300px",
                height: "35px",
              }}
            />
          </Stack>
          <IconButton
            aria-label="right"
            size={iconButtonSize}
            flexShrink={0}
            variant="ghost"
            disabled={
              !navigation?.canGoRightSpineItem &&
              !navigation?.canGoBottomSpineItem
            }
            onClick={() => {
              reader?.navigation.goToRightOrBottomSpineItem()
            }}
          >
            {isVerticalDirection ? (
              <RxDoubleArrowDown />
            ) : (
              <RxDoubleArrowRight />
            )}
          </IconButton>
        </HStack>
        <HStack alignSelf="stretch" alignItems="center" justifyContent="center">
          <Collapsible.Root
            open={isExtraOpen}
            flex={1}
            onOpenChange={({ open }) => {
              setIsExtraOpen(open)
            }}
            width="100%"
          >
            <Collapsible.Trigger
              paddingY={isShortLandscapeViewport ? 1 : 3}
              width="100%"
              display="flex"
              justifyContent="center"
            >
              <LuChevronDown
                style={{
                  transform: isExtraOpen ? "rotate(0deg)" : "rotate(180deg)",
                }}
              />
            </Collapsible.Trigger>
            <Collapsible.Content display="flex" justifyContent="center">
              <Box display="flex" overflowX="auto" px={4} pb={1}>
                <IconButton
                  aria-label="Help"
                  size={iconButtonSize}
                  variant="ghost"
                  onClick={() => onItemClick("help")}
                >
                  <LuCircleHelp />
                </IconButton>
                <IconButton
                  aria-label="Table of contents"
                  size={iconButtonSize}
                  variant="ghost"
                  onClick={() => onItemClick("toc")}
                >
                  <LuTableOfContents />
                </IconButton>
                {hasSearchEnhancer(reader) && (
                  <IconButton
                    aria-label="Search"
                    size={iconButtonSize}
                    variant="ghost"
                    onClick={() => onItemClick("search")}
                  >
                    <LuSearch />
                  </IconButton>
                )}
                <IconButton
                  aria-label="Zoom"
                  size={iconButtonSize}
                  variant={isZoomingIn ? "solid" : "ghost"}
                  onClick={() => {
                    if (isZoomingIn) {
                      reader?.zoom.exit({ animate: true })
                    } else {
                      reader?.zoom.enter({
                        animate: true,
                        scale: 2,
                      })
                    }
                  }}
                >
                  {isZoomingIn ? <LuZoomOut /> : <LuZoomIn />}
                </IconButton>
                <IconButton
                  aria-label="font size"
                  size={iconButtonSize}
                  onClick={() => {
                    onFontSizeMenuOpenChange(true)
                  }}
                  variant="ghost"
                >
                  <BiFontSize />
                </IconButton>
                <IconButton
                  aria-label="Theme"
                  size={iconButtonSize}
                  variant="ghost"
                  onClick={() => onItemClick("theme")}
                >
                  <LuPalette />
                </IconButton>
                <IconButton
                  aria-label="Layout"
                  size={iconButtonSize}
                  variant="ghost"
                  onClick={() => onItemClick("layout")}
                >
                  <LuColumns2 />
                </IconButton>
                {hasAnnotationsEnhancer(reader) && (
                  <IconButton
                    aria-label="Bookmarks"
                    size={iconButtonSize}
                    variant="ghost"
                    onClick={() => onItemClick("bookmarks")}
                  >
                    <BsBookmarks />
                  </IconButton>
                )}
                {hasAnnotationsEnhancer(reader) && (
                  <IconButton
                    aria-label="Annotations"
                    size={iconButtonSize}
                    variant="ghost"
                    onClick={() => onItemClick("annotations")}
                  >
                    <LuNotebookPen />
                  </IconButton>
                )}
                {hasRefitEnhancer(reader) && (
                  <IconButton
                    aria-label="Refit"
                    size={iconButtonSize}
                    variant="ghost"
                    onClick={() => {
                      onRefitMenuOpenChange(true)
                    }}
                    disabled={!isScrollingMode}
                  >
                    <MdOutlineFitScreen />
                  </IconButton>
                )}
                <IconButton
                  aria-label="Thumbnails"
                  size={iconButtonSize}
                  variant={isZoomingOut ? "solid" : "ghost"}
                  onClick={() => {
                    if (isZoomingOut) {
                      reader?.zoom.exit({ animate: true })
                    } else {
                      reader?.zoom.enter({
                        animate: true,
                        scale: 0.5,
                      })
                    }
                  }}
                >
                  <LuGalleryHorizontal />
                </IconButton>
                {hasGalleryEnhancer(reader) && (
                  <IconButton
                    aria-label="Gallery"
                    size={iconButtonSize}
                    variant="ghost"
                    onClick={() => onItemClick("gallery")}
                  >
                    <RiGalleryView2 />
                  </IconButton>
                )}
              </Box>
            </Collapsible.Content>
          </Collapsible.Root>
        </HStack>
      </QuickBar>
    )
  },
)
