import { useState } from "react"
import { useDropzone } from "react-dropzone"
import { keepUploadedBook, OPENABLE_BOOK_TYPES } from "./demoReader"
import { useOnPageRestoredFromCache } from "./useOnPageRestoredFromCache"

/**
 * Opens a book of the visitor's device in the reader, picked with `open` or
 * dropped on the element that takes `getRootProps`. The browser keeps the
 * file, where "Your books" lists it.
 */
export const useOpenOwnBook = () => {
  const [isOpeningBook, setIsOpeningBook] = useState(false)
  const [hasRejectedFile, setHasRejectedFile] = useState(false)

  // A page restored from the cache would still show the book as opening.
  useOnPageRestoredFromCache(() => setIsOpeningBook(false))

  const dropzone = useDropzone({
    accept: OPENABLE_BOOK_TYPES,
    maxFiles: 1,
    noClick: true,
    noKeyboard: true,
    onDropAccepted: async ([file]) => {
      if (!file) return

      setHasRejectedFile(false)
      setIsOpeningBook(true)

      window.location.assign(await keepUploadedBook(file))
    },
    onDropRejected: () => setHasRejectedFile(true),
  })

  return { ...dropzone, isOpeningBook, hasRejectedFile }
}
