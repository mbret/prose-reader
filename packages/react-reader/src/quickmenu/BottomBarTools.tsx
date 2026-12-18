import { HStack, Menu, Portal } from "@chakra-ui/react"
import { type ReactNode, useId } from "react"
import { BiFontSize } from "react-icons/bi"
import { BsBookmarks } from "react-icons/bs"
import {
  LuCircleHelp,
  LuColumns2,
  LuEllipsis,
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
import { useObserve } from "reactjrx"
import { map } from "rxjs"
import { LabelledIconButton } from "../components/LabelledIconButton.tsx"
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

/** A tool of the bottom bar: a button in the bar, or an item of its menu. */
type BottomBarTool = {
  label: string
  icon: ReactNode
  onSelect: () => void
  disabled?: boolean
}

/**
 * The tools the reader supports, in two groups. The bar shows the tools a
 * reader reaches for while reading, few enough to fit a phone. The More tools
 * menu holds the rest.
 */
const useBottomBarTools = (
  onItemClick: NonNullable<ReaderViewProps["onItemClick"]>,
) => {
  const reader = useReader()
  const { onFontSizeMenuOpenChange, onRefitMenuOpenChange } =
    useReaderViewContext()
  const { data: isScrollingMode } = useObserve(
    () =>
      reader?.settings.values$.pipe(
        map(
          ({ computedPageTurnMode }) => computedPageTurnMode === "scrollable",
        ),
      ),
    [reader],
  )
  const { data: zoomDirection } = useObserve(
    () =>
      reader?.zoom.state$.pipe(
        map(({ currentScale }) =>
          currentScale > 1 ? "in" : currentScale < 1 ? "out" : undefined,
        ),
      ),
    [reader],
  )
  const isZoomingIn = zoomDirection === "in"
  const isShowingThumbnails = zoomDirection === "out"

  const toolsInBar: BottomBarTool[] = [
    {
      label: "Table of contents",
      icon: <LuTableOfContents />,
      onSelect: () => onItemClick("toc"),
    },
    ...(hasSearchEnhancer(reader)
      ? [
          {
            label: "Search",
            icon: <LuSearch />,
            onSelect: () => onItemClick("search"),
          },
        ]
      : []),
    {
      label: "Font size",
      icon: <BiFontSize />,
      onSelect: () => onFontSizeMenuOpenChange(true),
    },
    {
      label: "Theme",
      icon: <LuPalette />,
      onSelect: () => onItemClick("theme"),
    },
  ]

  const toolsInMenu: BottomBarTool[] = [
    ...(hasAnnotationsEnhancer(reader)
      ? [
          {
            label: "Bookmarks",
            icon: <BsBookmarks />,
            onSelect: () => onItemClick("bookmarks"),
          },
          {
            label: "Annotations",
            icon: <LuNotebookPen />,
            onSelect: () => onItemClick("annotations"),
          },
        ]
      : []),
    {
      label: "Layout",
      icon: <LuColumns2 />,
      onSelect: () => onItemClick("layout"),
    },
    {
      label: isZoomingIn ? "Zoom out" : "Zoom in",
      icon: isZoomingIn ? <LuZoomOut /> : <LuZoomIn />,
      onSelect: () => {
        if (isZoomingIn) {
          reader?.zoom.exit({ animate: true })
        } else {
          reader?.zoom.enter({ animate: true, scale: 2 })
        }
      },
    },
    {
      label: isShowingThumbnails ? "Hide thumbnails" : "Show thumbnails",
      icon: <LuGalleryHorizontal />,
      onSelect: () => {
        if (isShowingThumbnails) {
          reader?.zoom.exit({ animate: true })
        } else {
          reader?.zoom.enter({ animate: true, scale: 0.5 })
        }
      },
    },
    ...(hasGalleryEnhancer(reader)
      ? [
          {
            label: "Gallery",
            icon: <RiGalleryView2 />,
            onSelect: () => onItemClick("gallery"),
          },
        ]
      : []),
    ...(hasRefitEnhancer(reader)
      ? [
          {
            label: "Viewport fit",
            icon: <MdOutlineFitScreen />,
            onSelect: () => onRefitMenuOpenChange(true),
            disabled: !isScrollingMode,
          },
        ]
      : []),
    {
      label: "Help",
      icon: <LuCircleHelp />,
      onSelect: () => onItemClick("help"),
    },
  ]

  return { toolsInBar, toolsInMenu }
}

const MoreToolsMenu = ({ tools }: { tools: BottomBarTool[] }) => {
  const triggerId = useId()

  return (
    <Menu.Root
      ids={{ trigger: triggerId }}
      lazyMount
      unmountOnExit
      positioning={{ placement: "top-end" }}
    >
      <Menu.Trigger asChild>
        <LabelledIconButton
          label="More tools"
          buttonId={triggerId}
          size="lg"
          variant="ghost"
        >
          <LuEllipsis />
        </LabelledIconButton>
      </Menu.Trigger>
      {/* The bar scrolls its overflow, which would clip a menu inside it. */}
      <Portal>
        <Menu.Positioner>
          <Menu.Content minWidth="12rem">
            {tools.map(({ label, icon, onSelect, disabled }) => (
              <Menu.Item
                // The label of a tool is unique, and a tool keeps its place.
                key={label}
                value={label}
                onSelect={onSelect}
                disabled={disabled}
              >
                {icon}
                {label}
              </Menu.Item>
            ))}
          </Menu.Content>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  )
}

/**
 * The tools of the bottom bar: the ones a reader reaches for while reading,
 * then a menu with the rest. The row fits the narrowest phone.
 */
export const BottomBarTools = ({
  onItemClick,
  children,
}: {
  onItemClick: NonNullable<ReaderViewProps["onItemClick"]>
  /**
   * Tools of the bar whose state the bottom bar keeps, such as the Read aloud
   * button, which shows the controls of the narration above. They come after
   * the other tools of the bar, before the More tools menu.
   */
  children?: ReactNode
}) => {
  const { toolsInBar, toolsInMenu } = useBottomBarTools(onItemClick)

  return (
    <HStack justifyContent="center" gap={1} px={2}>
      {toolsInBar.map(({ label, icon, onSelect, disabled }) => (
        <LabelledIconButton
          key={label}
          label={label}
          size="lg"
          variant="ghost"
          onClick={onSelect}
          disabled={disabled}
        >
          {icon}
        </LabelledIconButton>
      ))}
      {children}
      <MoreToolsMenu tools={toolsInMenu} />
    </HStack>
  )
}
