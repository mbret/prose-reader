import { memo } from "react"
import { AppDialog } from "../components/AppDialog.tsx"
import { AnnotationsDialogContent } from "./AnnotationsDialogContent.tsx"

export const AnnotationsDialog = memo(
  ({
    openWith,
    setOpen,
    onNavigate,
  }: {
    openWith: "bookmarks" | "annotations" | undefined
    setOpen: (open: boolean) => void
    onNavigate: () => void
  }) => {
    return (
      <AppDialog
        open={!!openWith}
        onOpenChange={setOpen}
        title="Annotations"
        contentProps={{ height: "100%" }}
        bodyProps={{ flex: 1 }}
      >
        <AnnotationsDialogContent
          onAnnotationOpen={onNavigate}
          defaultTab={openWith}
        />
      </AppDialog>
    )
  },
)
