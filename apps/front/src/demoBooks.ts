/**
 * How a page of the website opens a book in the demo's reader. The landing
 * page links its book shelf to the reader, and the demo's own pages do the
 * same, so both build the reader's routes here.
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
  "application/octet-stream": [".rar", ".cbr"],
  "application/epub+zip": [".epub"],
  "application/zip": [".cbz", ".epub"],
  "application/x-cbz": [".cbz"],
  "application/pdf": [".pdf"],
}

/**
 * The extensions of `OPENABLE_BOOK_TYPES`, for the `accept` attribute of a
 * file input.
 */
export const OPENABLE_BOOK_EXTENSIONS = [
  ...new Set(Object.values(OPENABLE_BOOK_TYPES).flat()),
].join(",")

/**
 * The reader's route for a sample book of `public/epubs`, relative to
 * `DEMO_BASE_PATH`. The reader fetches the book from the url its key encodes.
 */
export const getReaderRouteOfSampleBook = (filename: string) =>
  `/reader/${btoa(`${window.location.origin}/epubs/${filename}`)}`

/**
 * The reader's route for a book opened from the user's device, relative to
 * `DEMO_BASE_PATH`. The streamer reads the file from the browser's storage
 * when the key is a `file://` url.
 */
export const getReaderRouteOfUploadedBook = (name: string) =>
  `/reader/${btoa(encodeURIComponent(`file://epubs/${name}`))}`

/**
 * Keeps a book from the user's device in the browser's storage, under its file
 * name, where the demo's streamer finds it, and gives the reader's route for
 * it. The storage library loads on the first call, so a page that only links
 * to the demo does not download it.
 */
export const keepUploadedBook = async (file: File) => {
  const { default: localforage } = await import("localforage")

  await localforage.setItem(file.name, file)

  return getReaderRouteOfUploadedBook(file.name)
}
