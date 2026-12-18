import { Circle, Float } from "@chakra-ui/react"
import type {
  NarrationEnhancerAPI,
  NarrationState,
} from "@prose-reader/enhancer-narration"
import { LuSpeech } from "react-icons/lu"
import { useObserve } from "reactjrx"
import { distinctUntilChanged, map } from "rxjs"
import { LabelledIconButton } from "../components/LabelledIconButton.tsx"

const hasNarrationToControl = (narrationState: NarrationState) =>
  narrationState.status !== "idle"

/**
 * The button of the bottom bar that shows and hides the controls of the
 * narration. While the controls are hidden, a mark on the button tells of a
 * narration that plays or is paused.
 */
export const NarrationControlsToggle = ({
  narration,
  areControlsShown,
  onAreControlsShownChange,
}: {
  narration: NarrationEnhancerAPI["narration"]
  areControlsShown: boolean
  onAreControlsShownChange: (areControlsShown: boolean) => void
}) => {
  const { data: hasNarration } = useObserve(
    () =>
      narration.state$.pipe(map(hasNarrationToControl), distinctUntilChanged()),
    { defaultValue: hasNarrationToControl(narration.state) },
    [narration],
  )

  return (
    <LabelledIconButton
      label="Read aloud"
      size="lg"
      variant={areControlsShown ? "solid" : "ghost"}
      aria-expanded={areControlsShown}
      onClick={() => onAreControlsShownChange(!areControlsShown)}
      disabled={narration.hasNothingToNarrate}
    >
      <LuSpeech />
      {hasNarration && !areControlsShown && (
        <Float placement="top-end" offset="2">
          <Circle size="2" bg="colorPalette.solid" />
        </Float>
      )}
    </LabelledIconButton>
  )
}
