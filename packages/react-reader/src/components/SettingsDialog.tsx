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
 * Shared shell for the settings dialogs. Unlike `AppDialog`, it never fills
 * the screen, so that the page behind it shows each change.
 */
export const SettingsDialog = ({
  open,
  onOpenChange,
  title,
  children,
  contentProps,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  children: ReactNode
  contentProps?: Omit<ComponentProps<typeof DialogContent>, "children">
}) => {
  return (
    <DialogRoot
      lazyMount
      open={open}
      onOpenChange={(e) => onOpenChange(e.open)}
      placement="center"
    >
      <DialogContent {...contentProps}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody>{children}</DialogBody>
        <DialogFooter>
          <DialogActionTrigger asChild>
            <Button variant="outline">Close</Button>
          </DialogActionTrigger>
        </DialogFooter>
        <DialogCloseTrigger />
      </DialogContent>
    </DialogRoot>
  )
}
