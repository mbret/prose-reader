import { useCallback, useEffect, useState } from "react"
import { listUploadedBooks, removeUploadedBook } from "../demoReader"
import { useOnPageRestoredFromCache } from "../useOnPageRestoredFromCache"

type UploadedBook = Awaited<ReturnType<typeof listUploadedBooks>>[number]

/**
 * The books of the visitor's device that the browser keeps. The list is read
 * again when the page comes back from the cache, since the visitor may have
 * opened a new book in the meantime.
 */
export const useUploadedBooks = () => {
  const [uploadedBooks, setUploadedBooks] = useState<UploadedBook[]>([])

  const readUploadedBooks = useCallback(async () => {
    setUploadedBooks(await listUploadedBooks())
  }, [])

  useEffect(() => {
    readUploadedBooks()
  }, [readUploadedBooks])

  useOnPageRestoredFromCache(readUploadedBooks)

  const removeBook = async (name: string) => {
    await removeUploadedBook(name)
    await readUploadedBooks()
  }

  return { uploadedBooks, removeBook }
}
