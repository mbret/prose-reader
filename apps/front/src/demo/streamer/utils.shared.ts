import { createArchiveFromText } from "@prose-reader/archive-reader"
import { createArchiveFromMobi } from "@prose-reader/archive-reader/archives/createArchiveFromMobi"
import { createArchiveFromZipJs } from "@prose-reader/archive-reader/archives/createArchiveFromZipJs"
import { BlobReader, ZipReader } from "@zip.js/zip.js"
import localforage from "localforage"
import {
  KINDLE_BOOK_EXTENSIONS,
  STREAMER_URL_PREFIX,
} from "../constants.shared"

export const getStreamerBaseUrl = (url: URL) => {
  return `${url.origin}/${STREAMER_URL_PREFIX}`
}

type BookFile = { blob: Blob | File; url: string; filename: string }

export const getBookUrlFromKey = (key: string) => decodeURIComponent(atob(key))

export const getBookFileFromKey = async (key: string): Promise<BookFile> => {
  const demoEpubUrl = getBookUrlFromKey(key)
  const epubFilenameFromUrl = demoEpubUrl.substring(
    demoEpubUrl.lastIndexOf("/") + 1,
  )

  const responseOrFile = demoEpubUrl.startsWith(`file://`)
    ? await localforage.getItem<File>(epubFilenameFromUrl)
    : await fetch(demoEpubUrl)

  if (!responseOrFile) {
    throw new Error(`Unable to retrieve ${demoEpubUrl}`)
  }

  if (responseOrFile instanceof Response) {
    const blob = await responseOrFile.blob()

    return { blob, url: demoEpubUrl, filename: epubFilenameFromUrl }
  }

  return {
    blob: responseOrFile,
    url: demoEpubUrl,
    filename: epubFilenameFromUrl,
  }
}

/** Whether the file of `url` has the extension `extension`, such as `.mobi`, in any case. */
export const hasExtension = (url: string, extension: string) =>
  url.toLowerCase().endsWith(extension)

/** The archive of a book that is not a PDF: a text file, a Kindle book or a zip (EPUB, CBZ). */
export const createArchiveFromBookFile = async ({
  blob,
  url,
  filename,
}: BookFile) => {
  if (hasExtension(url, `.txt`)) {
    return await createArchiveFromText(blob, {
      mimeType: blob.type || "text/plain",
    })
  }

  if (
    KINDLE_BOOK_EXTENSIONS.some((extension) => hasExtension(url, extension))
  ) {
    return await createArchiveFromMobi(blob, { name: filename })
  }

  return await createArchiveFromZipJs(new ZipReader(new BlobReader(blob)), {
    name: filename,
    encodingFormat: blob.type || undefined,
  })
}
