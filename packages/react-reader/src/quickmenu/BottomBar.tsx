import { Box, Collapsible, HStack, Stack } from "@chakra-ui/react"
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
import { LabelledIconButton } from "../components/LabelledIconButton.tsx"
import {
  type ReaderViewProps,
  useReaderViewContext,
} from "../context/ReaderViewContext.ts"
import {
  hasAnnotationsEnhancer,
  hasGalleryEnhancer,
  hasNarrationEnhancer,
  hasRefitEnhancer,
  hasSearchEnhancer,
  useReader,
} from "../context/useReader.ts"
import { useReaderContextValue } from "../context/useReaderContext.ts"
import { NarrationControlsSection } from "../narration/NarrationControlsSection.tsx"
import { NarrationControlsToggle } from "../narration/NarrationControlsToggle.tsx"
import { PaginationInfoSection } from "./PaginationInfoSection.tsx"
import { QuickBar } from "./QuickBar.tsx"
import { Scrubber } from "./Scrubber.tsx"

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
    const isPreviousChapterOnLeftOrTop =
      isVerticalDirection || !reader?.context.isRTL()
    const hasAudioControls = useHasVisibleAudioTracks()
    const [isExtraOpen, setIsExtraOpen] = useState(true)
    const [areNarrationControlsToggledOn, setAreNarrationControlsToggledOn] =
      useState(false)
    const narration = hasNarrationEnhancer(reader)
      ? reader.narration
      : undefined
    const areNarrationControlsShown =
      areNarrationControlsToggledOn && !narration?.hasNothingToNarrate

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
        pt={2}
        pb="calc(var(--chakra-spacing-2) + env(safe-area-inset-bottom))"
        px={0}
        ref={boxRef}
        gap={1}
      >
        {hasAudioControls && <AudioControlsSection />}
        {narration && areNarrationControlsShown && (
          <NarrationControlsSection narration={narration} />
        )}
        <HStack
          flex={1}
          alignSelf="stretch"
          alignItems="center"
          justifyContent="center"
          maxWidth="100%"
          px={4}
        >
          <LabelledIconButton
            label={
              isPreviousChapterOnLeftOrTop ? "Previous chapter" : "Next chapter"
            }
            size="lg"
            variant="ghost"
            flexShrink={0}
            onClick={() => reader?.navigation.goToLeftOrTopSpineItem()}
            disabled={
              !navigation?.canGoLeftSpineItem && !navigation?.canGoTopSpineItem
            }
          >
            {isVerticalDirection ? <RxDoubleArrowUp /> : <RxDoubleArrowLeft />}
          </LabelledIconButton>
          <Stack
            flex={1}
            minW={0}
            maxW={400}
            gap={2}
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
          <LabelledIconButton
            label={
              isPreviousChapterOnLeftOrTop ? "Next chapter" : "Previous chapter"
            }
            size="lg"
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
          </LabelledIconButton>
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
              aria-label="Tools"
              paddingY="1"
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
                <LabelledIconButton
                  label="Help"
                  size="lg"
                  variant="ghost"
                  onClick={() => onItemClick("help")}
                >
                  <LuCircleHelp />
                </LabelledIconButton>
                <LabelledIconButton
                  label="Table of contents"
                  size="lg"
                  variant="ghost"
                  onClick={() => onItemClick("toc")}
                >
                  <LuTableOfContents />
                </LabelledIconButton>
                {hasSearchEnhancer(reader) && (
                  <LabelledIconButton
                    label="Search"
                    size="lg"
                    variant="ghost"
                    onClick={() => onItemClick("search")}
                  >
                    <LuSearch />
                  </LabelledIconButton>
                )}
                {narration && (
                  <NarrationControlsToggle
                    narration={narration}
                    areControlsShown={areNarrationControlsShown}
                    onAreControlsShownChange={setAreNarrationControlsToggledOn}
                  />
                )}
                <LabelledIconButton
                  label={isZoomingIn ? "Zoom out" : "Zoom in"}
                  size="lg"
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
                </LabelledIconButton>
                <LabelledIconButton
                  label="Font size"
                  size="lg"
                  onClick={() => {
                    onFontSizeMenuOpenChange(true)
                  }}
                  variant="ghost"
                >
                  <BiFontSize />
                </LabelledIconButton>
                <LabelledIconButton
                  label="Theme"
                  size="lg"
                  variant="ghost"
                  onClick={() => onItemClick("theme")}
                >
                  <LuPalette />
                </LabelledIconButton>
                <LabelledIconButton
                  label="Layout"
                  size="lg"
                  variant="ghost"
                  onClick={() => onItemClick("layout")}
                >
                  <LuColumns2 />
                </LabelledIconButton>
                {hasAnnotationsEnhancer(reader) && (
                  <LabelledIconButton
                    label="Bookmarks"
                    size="lg"
                    variant="ghost"
                    onClick={() => onItemClick("bookmarks")}
                  >
                    <BsBookmarks />
                  </LabelledIconButton>
                )}
                {hasAnnotationsEnhancer(reader) && (
                  <LabelledIconButton
                    label="Annotations"
                    size="lg"
                    variant="ghost"
                    onClick={() => onItemClick("annotations")}
                  >
                    <LuNotebookPen />
                  </LabelledIconButton>
                )}
                {hasRefitEnhancer(reader) && (
                  <LabelledIconButton
                    label="Viewport fit"
                    size="lg"
                    variant="ghost"
                    onClick={() => {
                      onRefitMenuOpenChange(true)
                    }}
                    disabled={!isScrollingMode}
                  >
                    <MdOutlineFitScreen />
                  </LabelledIconButton>
                )}
                <LabelledIconButton
                  label="Thumbnails"
                  size="lg"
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
                </LabelledIconButton>
                {hasGalleryEnhancer(reader) && (
                  <LabelledIconButton
                    label="Gallery"
                    size="lg"
                    variant="ghost"
                    onClick={() => onItemClick("gallery")}
                  >
                    <RiGalleryView2 />
                  </LabelledIconButton>
                )}
              </Box>
            </Collapsible.Content>
          </Collapsible.Root>
        </HStack>
      </QuickBar>
    )
  },
)
