import { HStack, Stack, Text } from "@chakra-ui/react"
import { memo } from "react"
import { IoIosArrowBack, IoMdMore } from "react-icons/io"
import { MdFullscreen, MdFullscreenExit } from "react-icons/md"
import { useFullscreen } from "../common/useFullscreen.ts"
import { LabelledIconButton } from "../components/LabelledIconButton.tsx"
import { useReader } from "../context/useReader.ts"
import { QuickBar } from "./QuickBar.tsx"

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

    return (
      <QuickBar
        present={open}
        position="top"
        height="64px"
        py={2}
        justifyContent="space-between"
      >
        <LabelledIconButton
          label="Back"
          size="lg"
          variant="ghost"
          flexShrink={0}
          onClick={() => onItemClick("back")}
        >
          <IoIosArrowBack />
        </LabelledIconButton>
        <Stack
          flex={1}
          maxW={600}
          gap={1}
          alignItems="center"
          overflow="auto"
          px={4}
        >
          <Text
            truncate
            maxWidth="100%"
            dir={manifest?.titleDirection ?? "auto"}
          >
            {manifest?.title}
          </Text>
        </Stack>
        <HStack>
          <LabelledIconButton
            label="More"
            size="lg"
            flexShrink={0}
            variant="ghost"
            onClick={() => onItemClick("more")}
          >
            <IoMdMore />
          </LabelledIconButton>
          {isFullscreenSupported && (
            <LabelledIconButton
              label={isFullscreen ? `Exit fullscreen` : `Enter fullscreen`}
              size="lg"
              flexShrink={0}
              variant="ghost"
              onClick={onToggleFullscreenClick}
            >
              {isFullscreen ? <MdFullscreenExit /> : <MdFullscreen />}
            </LabelledIconButton>
          )}
        </HStack>
      </QuickBar>
    )
  },
)
