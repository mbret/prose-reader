import { HStack, IconButton, Stack, Text } from "@chakra-ui/react"
import { memo } from "react"
import { IoIosArrowBack, IoMdMore } from "react-icons/io"
import { MdFullscreen, MdFullscreenExit } from "react-icons/md"
import { useFullscreen } from "../common/useFullscreen.ts"
import { useReader } from "../context/useReader.ts"
import { QuickBar } from "./QuickBar.tsx"
import { useIsShortLandscapeViewport } from "./useIsShortLandscapeViewport.ts"

export const TopBar = memo(
  ({
    open,
    onItemClick,
  }: {
    open: boolean
    onItemClick: (item: "more" | "back") => void
  }) => {
    const reader = useReader()
    const manifest = reader?.context.manifest
    const { isFullscreen, isFullscreenSupported, onToggleFullscreenClick } =
      useFullscreen()
    const isShortLandscapeViewport = useIsShortLandscapeViewport()
    const iconButtonSize = isShortLandscapeViewport ? "md" : "lg"

    return (
      <QuickBar
        present={open}
        position="top"
        height={isShortLandscapeViewport ? "56px" : "80px"}
        py={isShortLandscapeViewport ? 0 : 4}
        justifyContent="space-between"
      >
        <IconButton
          aria-label="left"
          size={iconButtonSize}
          variant="ghost"
          flexShrink={0}
          onClick={() => onItemClick("back")}
        >
          <IoIosArrowBack />
        </IconButton>
        <Stack
          flex={1}
          maxW={600}
          gap={1}
          alignItems="center"
          overflow="auto"
          px={4}
        >
          <Text truncate maxWidth="100%">
            {manifest?.title}
          </Text>
        </Stack>
        <HStack>
          <IconButton
            aria-label="right"
            size={iconButtonSize}
            flexShrink={0}
            variant="ghost"
            onClick={() => onItemClick("more")}
          >
            <IoMdMore />
          </IconButton>
          {isFullscreenSupported && (
            <IconButton
              aria-label={isFullscreen ? `Exit fullscreen` : `Enter fullscreen`}
              size={iconButtonSize}
              flexShrink={0}
              variant="ghost"
              onClick={onToggleFullscreenClick}
            >
              {isFullscreen ? <MdFullscreenExit /> : <MdFullscreen />}
            </IconButton>
          )}
        </HStack>
      </QuickBar>
    )
  },
)
