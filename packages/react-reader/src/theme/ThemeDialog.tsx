import { memo } from "react"
import { SettingsDialog } from "../components/SettingsDialog.tsx"
import { ThemeSection } from "./ThemeSection.tsx"

export const ThemeDialog = memo(function ThemeDialog({
  open,
  setOpen,
}: {
  open: boolean
  setOpen: (open: boolean) => void
}) {
  return (
    <SettingsDialog open={open} onOpenChange={setOpen} title="Theme">
      <ThemeSection />
    </SettingsDialog>
  )
})
