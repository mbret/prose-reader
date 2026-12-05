import { Link, List, Stack, Text } from "@chakra-ui/react"
import type { RuntimeAnnotation } from "@prose-reader/enhancer-annotations"
import { LuNotebookPen } from "react-icons/lu"
import { useObserve } from "reactjrx"
import { useReader } from "../context/useReader.ts"
import { useReaderContext } from "../context/useReaderContext.ts"
import { AnnotationNotFound } from "./AnnotationNotFound.tsx"

/**
 * A row of the Annotations dialog. It navigates to its annotation, or, when
 * the annotation shows nowhere in the book, opens its drawer, where the user
 * can edit its note or remove it.
 */
export const AnnotationListItem = ({
  annotation,
  onAnnotationOpen,
}: {
  annotation: RuntimeAnnotation
  /** Called when the user opens the annotation of this row, before it opens. */
  onAnnotationOpen: () => void
}) => {
  const reader = useReader()
  const context = useReaderContext()
  const { cfi } = annotation
  const isNotFoundInBook = annotation.itemIndex === undefined
  const { data: locatedAnnotation } = useObserve(
    () => reader?.locateResource({ cfi }),
    [reader, cfi],
  )
  const textContent =
    annotation.highlightedText ??
    locatedAnnotation?.meta.range?.toString() ??
    locatedAnnotation?.meta.node?.textContent
  const absolutePageIndex = locatedAnnotation?.meta.absolutePageIndex
  const pageNumber =
    absolutePageIndex === undefined ? undefined : absolutePageIndex + 1

  return (
    <List.Item>
      <Link asChild textAlign="start">
        <button
          type="button"
          onClick={() => {
            onAnnotationOpen()

            if (isNotFoundInBook) {
              context.update((state) => ({
                ...state,
                selectedHighlight: { highlight: annotation },
              }))
            } else {
              reader?.navigation.goToCfi(cfi)
            }
          }}
        >
          <List.Indicator
            asChild
            visibility={annotation.notes ? "visible" : "hidden"}
          >
            <LuNotebookPen />
          </List.Indicator>
          <Stack as="span" gap={0}>
            {textContent ? (
              <Text as="span" lineClamp={2} fontSize="md">
                {textContent}
              </Text>
            ) : (
              !isNotFoundInBook && (
                <Text as="span" lineClamp={2} fontSize="md" fontStyle="italic">
                  Page {pageNumber ?? "unknown"}
                </Text>
              )
            )}
            {isNotFoundInBook ? (
              <AnnotationNotFound />
            ) : (
              <Text
                as="span"
                fontStyle="italic"
                fontWeight="bold"
                fontSize="sm"
              >{`Book page: ${pageNumber ?? "unknown"}`}</Text>
            )}
          </Stack>
        </button>
      </Link>
    </List.Item>
  )
}
