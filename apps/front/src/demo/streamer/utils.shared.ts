import { createArchiveFromText } from "@prose-reader/archive-reader"
import { createArchiveFromZipJs } from "@prose-reader/archive-reader/archives/createArchiveFromZipJs"
import { BlobReader, ZipReader } from "@zip.js/zip.js"
import localforage from "localforage"
import { STREAMER_URL_PREFIX } from "../constants.shared"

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

export const createArchiveFromTextOrZipBookFile = async ({
  blob,
  url,
  filename,
}: BookFile) => {
  if (url.endsWith(`.txt`)) {
    return await createArchiveFromText(blob, {
      mimeType: blob.type || "text/plain",
    })
  }

  return await createArchiveFromZipJs(new ZipReader(new BlobReader(blob)), {
    orderByAlpha: true,
    name: filename,
    encodingFormat: blob.type || undefined,
  })
}
