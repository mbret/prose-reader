import { Button } from "@chakra-ui/react"
import type { ComponentProps, ReactNode } from "react"
import {
  DialogActionTrigger,
  DialogBody,
  DialogCloseTrigger,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogRoot,
  DialogTitle,
} from "./ui/dialog.tsx"

/**
 * Shared shell for the reader's centered dialogs (search, table of contents,
 * annotations, help, gallery). They all use the same root configuration, header
 * layout, cancel footer and close trigger; only the title, body content and a
 * few presentational props differ, which are forwarded through `contentProps`
 * and `bodyProps`.
 */
export const AppDialog = ({
  open,
  onOpenChange,
  title,
  children,
  contentProps,
  bodyProps,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  children: ReactNode
  contentProps?: Omit<ComponentProps<typeof DialogContent>, "children">
  bodyProps?: Omit<ComponentProps<typeof DialogBody>, "children">
}) => {
  return (
    <DialogRoot
      lazyMount
      placement="center"
      open={open}
      onOpenChange={(e) => onOpenChange(e.open)}
      size={{ mdDown: "full", md: "lg" }}
      scrollBehavior="inside"
    >
      {/* Where the dialog fills the screen, its background reaches the edges
      and its content, close button included, stays in the safe area. */}
      <DialogContent
        pt={{ mdDown: "env(safe-area-inset-top)" }}
        pb={{ mdDown: "env(safe-area-inset-bottom)" }}
        pl={{ mdDown: "env(safe-area-inset-left)" }}
        pr={{ mdDown: "env(safe-area-inset-right)" }}
        {...contentProps}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody {...bodyProps}>{children}</DialogBody>
        <DialogFooter>
          <DialogActionTrigger asChild>
            <Button variant="outline">Cancel</Button>
          </DialogActionTrigger>
        </DialogFooter>
        <DialogCloseTrigger
          top={{
            base: "2",
            mdDown: "calc(var(--chakra-spacing-2) + env(safe-area-inset-top))",
          }}
          insetEnd={{
            base: "2",
            mdDown:
              "calc(var(--chakra-spacing-2) + env(safe-area-inset-right))",
          }}
        />
      </DialogContent>
    </DialogRoot>
  )
}
