import { Link, List, Stack, Text } from "@chakra-ui/react"
import React, { memo } from "react"
import { LuCircleCheck } from "react-icons/lu"
import { useObserve } from "reactjrx"
import { useReader } from "../context/useReader.ts"
import { getDeepestChapterInfo } from "../pagination/getDeepestChapterInfo.ts"
import { usePagination } from "../pagination/usePagination.ts"

export const TableOfContentsDialogContent = memo(
  ({ onNavigate }: { onNavigate: () => void }) => {
    const reader = useReader()
    const { data: { manifest } = {} } =
      useObserve(() => reader?.context, [reader]) ?? {}
    const { nav } = manifest ?? {}
    const pagination = usePagination()
    const toc = nav?.toc || []
    const absolutePageIndex = pagination?.begin.absolutePageIndex

    const currentSubChapter = getDeepestChapterInfo(
      pagination?.begin.chapterInfo,
    )

    const buildTocForItem = (
      tocItem: (typeof toc)[number],
      index: number,
      lvl: number,
    ) => (
      <React.Fragment key={index}>
        <List.Item
          pl={4 * (lvl + 1)}
          style={{
            display: "flex",
            alignItems: "center",
          }}
        >
          <Link asChild textAlign="start">
            <button
              type="button"
              onClick={() => {
                onNavigate()

                reader?.navigation.goToUrl(tocItem.href)
              }}
            >
              {currentSubChapter?.path === tocItem.path && (
                <List.Indicator asChild>
                  <LuCircleCheck />
                </List.Indicator>
              )}
              {currentSubChapter?.path !== tocItem.path && (
                <List.Indicator asChild visibility="hidden">
                  <LuCircleCheck />
                </List.Indicator>
              )}
              <Stack as="span" gap={0}>
                <Text as="span" fontSize="md">
                  {tocItem.title || tocItem.path}
                </Text>
                {currentSubChapter?.path === tocItem.path &&
                  absolutePageIndex !== undefined && (
                    <Text
                      as="span"
                      fontStyle="italic"
                      fontWeight="bold"
                      fontSize="sm"
                    >{`Currently on page ${absolutePageIndex + 1}`}</Text>
                  )}
              </Stack>
            </button>
          </Link>
        </List.Item>
        {tocItem.contents.length > 0 && (
          <List.Root as="div" gap={2}>
            {tocItem.contents.map((tocItem, index) =>
              buildTocForItem(tocItem, index, lvl + 1),
            )}
          </List.Root>
        )}
      </React.Fragment>
    )

    return (
      <List.Root gap={3} overflowY="auto" py={4} flex={1}>
        {nav?.toc.map((tocItem, index) => buildTocForItem(tocItem, index, 0))}
      </List.Root>
    )
  },
)
