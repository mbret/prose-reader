import { IconButton, Link, List, Menu, Stack, Text } from "@chakra-ui/react"
import type { RuntimeAnnotation } from "@prose-reader/enhancer-annotations"
import { useMemo } from "react"
import {
  LuEllipsisVertical,
  LuNotebookPen,
  LuTriangleAlert,
} from "react-icons/lu"
import { useObserve } from "reactjrx"
import { useBook } from "../context/useBook.ts"
import { useReader } from "../context/useReader.ts"
import { useReaderContextValue } from "../context/useReaderContext.ts"

/**
 * A row of the Annotations dialog. It navigates to its annotation. An
 * annotation whose cfi names no spine item of the book, such as one that
 * cannot be read, is not found in this book: the reader would ignore the
 * navigation, so its row is disabled. A row has a menu to delete its
 * annotation when the app handles deletions.
 */
export const AnnotationListItem = ({
  annotation,
  onNavigate,
}: {
  annotation: RuntimeAnnotation
  onNavigate: () => void
}) => {
  const reader = useReader()
  const { onAnnotationDelete } = useReaderContextValue(["onAnnotationDelete"])
  const { cfi, parsedCfi } = annotation
  const book = useBook()
  const isNotFoundInBook = useMemo(
    () => !!book && !book.spineItemsManager.get(parsedCfi?.itemIndex),
    [book, parsedCfi],
  )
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
    <List.Item display="flex" alignItems="flex-start" gap={2}>
      <Link asChild textAlign="start" flex={1}>
        <button
          type="button"
          disabled={isNotFoundInBook}
          onClick={() => {
            onNavigate()

            reader?.navigation.goToCfi(cfi)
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
              <Text
                as="span"
                display="inline-flex"
                alignItems="center"
                gap={1}
                color="fg.error"
                fontSize="sm"
              >
                <LuTriangleAlert aria-hidden />
                Not found in this book
              </Text>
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
      {onAnnotationDelete && (
        <Menu.Root lazyMount unmountOnExit>
          <Menu.Trigger asChild>
            <IconButton
              size="xs"
              variant="ghost"
              aria-label="Annotation actions"
            >
              <LuEllipsisVertical />
            </IconButton>
          </Menu.Trigger>
          {/* Not portalled: a portalled menu shows under the dialog. */}
          <Menu.Positioner>
            <Menu.Content>
              <Menu.Item
                value="delete"
                color="fg.error"
                onSelect={() => onAnnotationDelete(annotation.id)}
              >
                Delete
              </Menu.Item>
            </Menu.Content>
          </Menu.Positioner>
        </Menu.Root>
      )}
    </List.Item>
  )
}
