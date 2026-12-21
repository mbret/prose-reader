import { Box, Text } from "@chakra-ui/react"
import type { SpineItem } from "@prose-reader/core"
import { memo } from "react"
import { useObserve } from "reactjrx"
import { useMeasure } from "../common/useMeasure.ts"
import { AppDialog } from "../components/AppDialog.tsx"
import { useBook } from "../context/useBook.ts"
import { useReader } from "../context/useReader.ts"
import { useAttachSnapshot } from "./useAttachSnapshot.ts"

const GalleryItem = memo(
  ({ item, onNavigated }: { item: SpineItem; onNavigated: () => void }) => {
    const [setElement, measures, element] = useMeasure()
    const reader = useReader()

    useAttachSnapshot(element, item, measures)

    const { data: locatedResource } = useObserve(
      () => reader?.locateResource(item, { mode: "shallow" }),
      [reader, item],
    )

    return (
      <Box
        width="100%"
        aspectRatio="2/3"
        border="1px solid"
        borderColor="border"
        borderRadius="md"
        data-grid-item
        cursor="pointer"
        position="relative"
        overflow="hidden"
        onClick={() => {
          onNavigated()
          reader?.navigation.goToSpineItem({ indexOrId: item })
        }}
      >
        <Box
          height="100%"
          width="100%"
          overflow="hidden"
          pointerEvents="none"
          ref={setElement}
        />
        {/* iframe nullifying overlay. Ensure there are no pointer interceptions, especially on iPadOS */}
        <Box position="absolute" inset={0} zIndex={1} aria-hidden="true" />
        <Text
          position="absolute"
          bottom={0}
          left="0"
          right="0"
          zIndex={2}
          textAlign="center"
          bgColor="bg.panel"
          color="fg"
          p={4}
          fontSize="xs"
        >
          Page {(locatedResource?.meta?.absolutePageIndex ?? 0) + 1}
        </Text>
      </Box>
    )
  },
)

export const GalleryDialog = memo(
  ({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) => {
    const items = useBook()?.spineItemsManager.items

    return (
      <AppDialog
        open={open}
        onOpenChange={setOpen}
        title="Gallery"
        contentProps={{ height: "100%" }}
      >
        <Box
          gridTemplateColumns={[
            "repeat(2, minmax(0, 1fr))",
            "repeat(3, minmax(0, 1fr))",
          ]}
          display="grid"
          gap={[2, 4]}
          pt={2}
          data-grid
        >
          {items?.map((item) => (
            <GalleryItem
              key={item.item.id}
              item={item}
              onNavigated={() => {
                setOpen(false)
              }}
            />
          ))}
        </Box>
      </AppDialog>
    )
  },
)
