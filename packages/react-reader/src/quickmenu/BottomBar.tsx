import { HStack, Stack } from "@chakra-ui/react"
import { observeResize } from "@prose-reader/core"
import { memo, useEffect, useRef, useState } from "react"
import {
  RxDoubleArrowDown,
  RxDoubleArrowLeft,
  RxDoubleArrowRight,
  RxDoubleArrowUp,
} from "react-icons/rx"
import { useObserve } from "reactjrx"
import { animationFrameScheduler, observeOn } from "rxjs"
import { AudioControlsSection } from "../audio/AudioControlsSection.tsx"
import { useHasVisibleAudioTracks } from "../audio/useHasVisibleAudioTracks.ts"
import { LabelledIconButton } from "../components/LabelledIconButton.tsx"
import type { ReaderViewProps } from "../context/ReaderViewContext.ts"
import { useBook } from "../context/useBook.ts"
import { hasNarrationEnhancer, useReader } from "../context/useReader.ts"
import { useReaderContextValue } from "../context/useReaderContext.ts"
import { NarrationControlsSection } from "../narration/NarrationControlsSection.tsx"
import { NarrationControlsToggle } from "../narration/NarrationControlsToggle.tsx"
import { BottomBarTools } from "./BottomBarTools.tsx"
import {
  ChapterTitleOfPosition,
  PageCounterOfPosition,
} from "./PositionInBook.tsx"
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
    const book = useBook()
    const { quickMenuBottomBarBoundingBoxSignal } = useReaderContextValue([
      "quickMenuBottomBarBoundingBoxSignal",
    ])
    const { data: navigation } = useObserve(
      () => reader?.navigation.state$,
      [reader],
    )
    const { data: settings } = useObserve(
      () => reader?.settings.values$,
      [reader],
    )
    const isVerticalDirection =
      settings?.computedPageTurnDirection === "vertical"
    const isPreviousChapterOnLeftOrTop = isVerticalDirection || !book?.isRTL
    const hasAudioControls = useHasVisibleAudioTracks()
    const [areNarrationControlsToggledOn, setAreNarrationControlsToggledOn] =
      useState(false)
    const narration = hasNarrationEnhancer(reader)
      ? reader.narration
      : undefined
    const { data: hasNothingToNarrate } = useObserve(
      () => narration?.hasNothingToNarrate$,
      { defaultValue: narration?.hasNothingToNarrate ?? true },
      [narration],
    )
    const areNarrationControlsShown =
      areNarrationControlsToggledOn && !hasNothingToNarrate

    useEffect(() => {
      if (!boxRef.current) return

      /**
       * The size reaches React in the next frame. An update in the observer's
       * callback renders at once, while the browser still reports resizes,
       * along with any other pending render: the bar can grow there, such as
       * when the book's first layout fills it in. The browser then leaves its
       * new size undelivered and sends the page an error.
       */
      const subscription = observeResize(boxRef.current)
        .pipe(observeOn(animationFrameScheduler))
        .subscribe((entries) => {
          for (const entry of entries) {
            quickMenuBottomBarBoundingBoxSignal.update(entry)
          }
        })

      return () => {
        subscription.unsubscribe()
      }
    }, [quickMenuBottomBarBoundingBoxSignal])

    return (
      <QuickBar
        present={open}
        position="bottom"
        flexDirection="column"
        overflow="auto"
        pt={2}
        pb={1}
        px={0}
        ref={boxRef}
        gap={1}
      >
        {hasAudioControls && <AudioControlsSection />}
        {narration && areNarrationControlsShown && (
          <NarrationControlsSection narration={narration} />
        )}
        <Stack
          alignSelf="stretch"
          alignItems="center"
          gap={0}
          width="100%"
          maxWidth="md"
          marginX="auto"
          px={2}
        >
          <ChapterTitleOfPosition />
          <HStack alignSelf="stretch" gap={1}>
            <LabelledIconButton
              label={
                isPreviousChapterOnLeftOrTop
                  ? "Previous chapter"
                  : "Next chapter"
              }
              size="md"
              variant="ghost"
              flexShrink={0}
              onClick={() => reader?.navigation.goToLeftOrTopSpineItem()}
              disabled={
                !navigation?.canGoLeftSpineItem &&
                !navigation?.canGoTopSpineItem
              }
            >
              {isVerticalDirection ? (
                <RxDoubleArrowUp />
              ) : (
                <RxDoubleArrowLeft />
              )}
            </LabelledIconButton>
            {/* The scrubber keeps its space while it is hidden, so that the
            controls do not move between chapters. */}
            <Scrubber
              style={{
                flex: 1,
                minWidth: 0,
                height: "35px",
                // Room for the half of the handle that passes each end.
                marginInline: "12px",
              }}
            />
            <LabelledIconButton
              label={
                isPreviousChapterOnLeftOrTop
                  ? "Next chapter"
                  : "Previous chapter"
              }
              size="md"
              variant="ghost"
              flexShrink={0}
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
          <PageCounterOfPosition />
        </Stack>
        <BottomBarTools onItemClick={onItemClick}>
          {narration && (
            <NarrationControlsToggle
              narration={narration}
              disabled={hasNothingToNarrate}
              areControlsShown={areNarrationControlsShown}
              onAreControlsShownChange={setAreNarrationControlsToggledOn}
            />
          )}
        </BottomBarTools>
      </QuickBar>
    )
  },
)
