import { Button } from "@chakra-ui/react"
import { FaEdit } from "react-icons/fa"
import { LuNotebookPen } from "react-icons/lu"
import { useObserve } from "reactjrx"
import { EMPTY, endWith, map, switchMap, takeUntil } from "rxjs"
import { FloatingMenu } from "../common/FloatingMenu.tsx"
import { useReaderContext } from "../context/useReaderContext.ts"
import { useReaderWithAnnotations } from "./useReaderWithAnnotations.ts"

export const AnnotateControls = () => {
  const reader = useReaderWithAnnotations()
  const context = useReaderContext()
  const { data: isOpen } = useObserve(
    () =>
      reader?.selection.selectionOver$.pipe(
        switchMap(({ selection }) =>
          context.pipe(
            map(({ selectedHighlight }) => {
              // The drawer clears the selection, then closes. The reader
              // reports the end of the selection only after that.
              const isTextStillSelected = !selection.isCollapsed

              return isTextStillSelected && !selectedHighlight
            }),
            takeUntil(reader.selection.selectionEnd$),
            endWith(false),
          ),
        ),
      ) ?? EMPTY,
    { defaultValue: false },
    [reader, context],
  )

  return (
    <FloatingMenu present={isOpen}>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          const selectionToAnnotate = reader?.selection.getSelection()

          if (!selectionToAnnotate) return

          const newHighlight =
            reader?.annotations.createAnnotation(selectionToAnnotate)

          if (!newHighlight) return

          context.update((state) => ({
            ...state,
            selectedHighlight: { newHighlight },
          }))
        }}
      >
        <FaEdit />
        Annotate
      </Button>
      <Button variant="outline" size="sm" disabled>
        <LuNotebookPen />
        Bookmark
      </Button>
    </FloatingMenu>
  )
}
