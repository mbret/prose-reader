import { Flex, type FlexProps, Presence } from "@chakra-ui/react"
import { memo, type ReactNode, type RefObject } from "react"

/**
 * A bar of the quick menu, pinned to the top or the bottom edge of the screen.
 * Its background reaches that edge and both sides, and its content stays in
 * the safe area: clear of a notch, the system bars and rounded corners, when
 * the page draws under them. The props other than `present`, `position` and
 * `ref` lay out that content.
 */
export const QuickBar = memo(
  ({
    children,
    present,
    position,
    ref,
    ...contentProps
  }: {
    present: boolean
    position: "top" | "bottom"
    ref?: RefObject<HTMLDivElement | null>
    children: ReactNode
  } & FlexProps) => {
    return (
      <Presence
        ref={ref}
        present={present}
        position="absolute"
        width="100%"
        {...(position === "bottom"
          ? { bottom: 0, pb: "env(safe-area-inset-bottom)" }
          : { top: 0, pt: "env(safe-area-inset-top)" })}
        pl="env(safe-area-inset-left)"
        pr="env(safe-area-inset-right)"
        animationName={
          position === "bottom"
            ? {
                _open: "slide-from-bottom, fade-in",
                _closed: "slide-to-bottom, fade-out",
              }
            : {
                _open: "slide-from-top, fade-in",
                _closed: "slide-to-top, fade-out",
              }
        }
        animationDuration="moderate"
        bgColor="bg.panel"
        shadow="md"
      >
        <Flex
          flexDirection="row"
          alignItems="center"
          justifyContent="center"
          p={4}
          {...contentProps}
        >
          {children}
        </Flex>
      </Presence>
    )
  },
)
