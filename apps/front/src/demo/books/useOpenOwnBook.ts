import { useDropzone } from "react-dropzone"
import { useNavigate } from "react-router"
import { keepUploadedBook, OPENABLE_BOOK_TYPES } from "../../demoBooks"
import { toaster } from "../components/ui/toaster"
import { useUploadedBooks } from "./useUploadedBooks"

/**
 * Opens a book from the user's device, picked with `open` or dropped on the
 * element that takes `getRootProps`: the demo keeps the file in the browser's
 * storage, where "Your books" lists it, and opens it in the reader.
 */
export const useOpenOwnBook = () => {
  const navigate = useNavigate()
  const { refetch: refetchUploadedBooks } = useUploadedBooks()

  return useDropzone({
    accept: OPENABLE_BOOK_TYPES,
    maxFiles: 1,
    noClick: true,
    noKeyboard: true,
    onDropAccepted: async ([file]) => {
      if (!file) return

      const readerRoute = await keepUploadedBook(file)
      await refetchUploadedBooks()

      navigate(readerRoute)
    },
    onDropRejected: () => {
      toaster.create({
        type: "error",
        title: "This file cannot be opened",
        description: "Open one EPUB, CBZ, CBR, PDF or TXT file.",
      })
    },
  })
}
