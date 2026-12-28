import { memo } from "react"
import { SettingsDialog } from "../components/SettingsDialog.tsx"
import { FontSizeSection } from "./FontSizeSection.tsx"

export const FontSizeControlsDialog = memo(
  ({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) => {
    return (
      <SettingsDialog
        open={open}
        onOpenChange={setOpen}
        title="Font size"
        contentProps={{ maxH: "40vh", overflow: "auto" }}
      >
        <FontSizeSection />
      </SettingsDialog>
    )
  },
)
