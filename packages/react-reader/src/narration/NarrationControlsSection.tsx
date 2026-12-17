import { HStack, Spinner, Text } from "@chakra-ui/react"
import type {
  NarrationEndOfPlayback,
  NarrationEnhancerAPI,
  NarrationState,
} from "@prose-reader/enhancer-narration"
import { LuPause, LuPlay, LuSquare } from "react-icons/lu"
import { useObserve } from "reactjrx"
import { LabelledIconButton } from "../components/LabelledIconButton.tsx"
import { BottomBarPlayerCard } from "../quickmenu/BottomBarPlayerCard.tsx"

type NarrationControlsDisplay = {
  /** What the narration is doing. */
  statusText: string
  /** The name of the button that plays or pauses. */
  playbackButtonLabel: string
  /**
   * Whether the narration is asked to play: a unit is heard, or is about to
   * be. The playback button then pauses.
   */
  isPlaybackUnderWay: boolean
  /** Whether a source paused the narration by failing. */
  hasError: boolean
  /** Whether a playback is asked and no unit is heard yet. */
  isPreparing: boolean
  /** Whether there is a narration to stop. */
  canStop: boolean
}

const getStatusTextOfIdleNarration = (
  endOfPlayback: NarrationEndOfPlayback | undefined,
): string => {
  switch (endOfPlayback) {
    case undefined:
      return "Read aloud"
    case "endOfBook":
      return "End of the book"
    case "nothingToNarrate":
      return "Nothing to read aloud"
  }
}

const getDisplayOfNarrationState = (
  narrationState: NarrationState,
): NarrationControlsDisplay => {
  switch (narrationState.status) {
    case "idle":
      return {
        statusText: getStatusTextOfIdleNarration(narrationState.endOfPlayback),
        playbackButtonLabel: "Read aloud",
        isPlaybackUnderWay: false,
        hasError: false,
        isPreparing: false,
        canStop: false,
      }
    case "loading":
      return {
        statusText: "Preparing to read aloud...",
        playbackButtonLabel: "Pause reading aloud",
        isPlaybackUnderWay: true,
        hasError: false,
        isPreparing: true,
        canStop: true,
      }
    case "playing":
      return {
        statusText: "Reading aloud",
        playbackButtonLabel: "Pause reading aloud",
        isPlaybackUnderWay: true,
        hasError: false,
        isPreparing: false,
        canStop: true,
      }
    case "paused":
      return narrationState.hasError
        ? {
            statusText: "Reading failed",
            playbackButtonLabel: "Try reading aloud again",
            isPlaybackUnderWay: false,
            hasError: true,
            isPreparing: false,
            canStop: true,
          }
        : {
            statusText: "Reading paused",
            playbackButtonLabel: "Resume reading aloud",
            isPlaybackUnderWay: false,
            hasError: false,
            isPreparing: false,
            canStop: true,
          }
  }
}

/** Play, pause and stop for the narration of a reader. */
export const NarrationControlsSection = ({
  narration,
}: {
  narration: NarrationEnhancerAPI["narration"]
}) => {
  const { data: narrationState } = useObserve(
    () => narration.state$,
    { defaultValue: narration.state },
    [narration],
  )
  const {
    statusText,
    playbackButtonLabel,
    isPlaybackUnderWay,
    hasError,
    isPreparing,
    canStop,
  } = getDisplayOfNarrationState(narrationState)

  return (
    <BottomBarPlayerCard>
      <LabelledIconButton
        label={playbackButtonLabel}
        size="sm"
        variant="ghost"
        onClick={() => {
          if (isPlaybackUnderWay) {
            narration.pause()
          } else {
            narration.play()
          }
        }}
      >
        {isPlaybackUnderWay ? <LuPause /> : <LuPlay />}
      </LabelledIconButton>
      <HStack flex={1} minW={0} gap={2}>
        {isPreparing && <Spinner size="xs" />}
        <Text
          role="status"
          fontSize="sm"
          color={hasError ? "fg.error" : "fg.muted"}
          truncate
        >
          {statusText}
        </Text>
      </HStack>
      <LabelledIconButton
        label="Stop reading aloud"
        size="sm"
        variant="ghost"
        onClick={() => {
          narration.stop()
        }}
        disabled={!canStop}
      >
        <LuSquare />
      </LabelledIconButton>
    </BottomBarPlayerCard>
  )
}
