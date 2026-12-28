import { Stack } from "@chakra-ui/react"
import { memo } from "react"
import { SettingsDialog } from "../components/SettingsDialog.tsx"
import { SpreadSection } from "./SpreadSection.tsx"

/**
 * How the book is laid out on the screen. One dialog for every layout
 * setting, each in its own section, rather than a quick menu button each.
 */
export const LayoutDialog = memo(
  ({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) => {
    return (
      <SettingsDialog open={open} onOpenChange={setOpen} title="Layout">
        <Stack gap={6}>
          <SpreadSection />
        </Stack>
      </SettingsDialog>
    )
  },
)
