import type { Reader } from "@prose-reader/core"
import type { SwipeRecognizer } from "gesturx"
import { filter, map, tap } from "rxjs"
import type { GesturesSettingsManager } from "../SettingsManager.ts"

export const registerSwipe = ({
  reader,
  recognizer,
  settingsManager,
}: {
  recognizer: SwipeRecognizer
  reader: Reader
  settingsManager: GesturesSettingsManager
}) =>
  recognizer.events$.pipe(
    filter(() => settingsManager.values.panNavigation === "swipe"),
    tap((event) => {
      const { computedPageTurnDirection } = reader.settings.values

      if (computedPageTurnDirection === "vertical") {
        if (event.velocityY < -0.5) {
          reader?.navigation.turnRight()
        }
        if (event.velocityY > 0.5) {
          reader?.navigation.turnLeft()
        }
      } else {
        if (event.velocityX < -0.5) {
          reader?.navigation.turnRight()
        }
        if (event.velocityX > 0.5) {
          reader?.navigation.turnLeft()
        }
      }
    }),
    map((event) => ({ type: "swipe" as const, gestureEvent: event })),
  )
