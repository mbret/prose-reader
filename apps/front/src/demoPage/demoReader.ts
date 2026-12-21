import { DEMO_READER_PATH } from "../constants"
import { KINDLE_BOOK_EXTENSIONS } from "../demo/constants.shared"

/**
 * How the demo page opens a book in the demo's reader: the reader's address
 * for a book, and the books of the visitor's device that the browser keeps
 * for it.
 */

/**
 * The files the demo can open, by MIME type, in the shape of the `accept`
 * option of react-dropzone. Browsers give some of these files a generic type,
 * so the extension decides.
 */
export const OPENABLE_BOOK_TYPES: Record<string, string[]> = {
  "text/plain": [".txt"],
  "application/vnd.rar": [".rar", ".cbr"],
  "application/x-rar-compressed": [".rar", ".cbr"],
  "application/x-rar": [".rar", ".cbr"],
  "application/octet-stream": [".rar", ".cbr", ...KINDLE_BOOK_EXTENSIONS],
  "application/epub+zip": [".epub"],
  "application/zip": [".cbz", ".epub"],
  "application/x-cbz": [".cbz"],
  "application/pdf": [".pdf"],
  "application/x-mobipocket-ebook": [".mobi", ".prc"],
  "application/vnd.amazon.ebook": [".azw"],
  "application/vnd.amazon.mobi8-ebook": [".azw3"],
}

/**
 * Where the reader opens a sample book of `public/epubs`: it fetches the book
 * from the url that the last segment encodes. `readingModes` are the modes
 * the reader takes from the query, such as `free&vertical`.
 */
export const getReaderHrefOfSampleBook = (
  filename: string,
  readingModes?: string,
) =>
  `${DEMO_READER_PATH}/${btoa(`${window.location.origin}/epubs/${filename}`)}${readingModes ? `?${readingModes}` : ""}`

/**
 * Where the reader opens a book of the visitor's device. The streamer reads
 * the file from the browser's storage when the key is a `file://` url.
 */
const getReaderHrefOfUploadedBook = (name: string) =>
  `${DEMO_READER_PATH}/${btoa(encodeURIComponent(`file://epubs/${name}`))}`

/**
 * The storage where the demo keeps the books of the visitor's device, under
 * their file name, and where its streamer finds them. The library loads on
 * the first use, after the page shows.
 */
const loadUploadedBooksStorage = async () =>
  (await import("localforage")).default

/**
 * Keeps a book of the visitor's device in the browser's storage, and gives the
 * reader's address for it.
 */
export const keepUploadedBook = async (file: File) => {
  const storage = await loadUploadedBooksStorage()

  await storage.setItem(file.name, file)

  return getReaderHrefOfUploadedBook(file.name)
}

/** The books of the visitor's device that the browser keeps, by file name. */
export const listUploadedBooks = async () => {
  const storage = await loadUploadedBooksStorage()
  const names = await storage.keys()

  return names.map((name) => ({
    name,
    href: getReaderHrefOfUploadedBook(name),
  }))
}

export const removeUploadedBook = async (name: string) => {
  const storage = await loadUploadedBooksStorage()

  await storage.removeItem(name)
}
