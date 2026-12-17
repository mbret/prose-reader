import { getUriExtension } from "./uri.ts"

/**
 * The media type a file name or an archive path's extension registers. A `#`
 * or a `?` is part of the name: use `detectMimeTypeFromUrl` for a url.
 */
export const detectMimeTypeFromName = (name: string) => {
  // extensions are case-insensitive (`COVER.JPG` is a jpeg)
  const extension = getUriExtension(name).toLowerCase()

  switch (extension) {
    case `png`:
      return `image/png`
    case `jpg`:
      return `image/jpg`
    case `jpeg`:
      return `image/jpeg`
    case `gif`:
      return `image/gif`
    case `webp`:
      return `image/webp`
    case `avif`:
      return `image/avif`
    case `bmp`:
      return `image/bmp`
    case `tif`:
    case `tiff`:
      return `image/tiff`
    case `svg`:
      return `image/svg+xml`
    case `txt`:
      return `text/plain`
    case `xhtml`:
      return `application/xhtml+xml`
    case `mp3`:
      return `audio/mpeg`
    case `m4a`:
    case `m4b`:
      return `audio/mp4`
    case `aac`:
      return `audio/aac`
    case `ogg`:
    case `oga`:
      return `audio/ogg`
    case `wav`:
      return `audio/wav`
    case `flac`:
      return `audio/flac`
    case `opus`:
      return `audio/opus`
  }

  return undefined
}

/**
 * The media type a url's path registers. Its query and fragment are not part
 * of the file name.
 */
export const detectMimeTypeFromUrl = (url: string) =>
  detectMimeTypeFromName(url.split(/[?#]/)[0] ?? url)

export const isXmlBasedMimeType = ({
  mimeType,
  uri,
}: {
  uri?: string
  mimeType?: string
}) => {
  const _mimeType = mimeType ?? detectMimeTypeFromName(uri ?? "")

  return _mimeType?.startsWith(`application/xhtml+xml`)
}

/**
 * Discrete media MIME types represent a single self-contained unit
 * (an image, an audio track, a video clip) as opposed to document
 * content that may need reflowable layout.
 */
export const isMediaContentMimeType = (mimeType: string) =>
  mimeType.startsWith("image/") ||
  mimeType.startsWith("audio/") ||
  mimeType.startsWith("video/")

/**
 * The media type of a content type: without its parameters, such as a
 * charset, and in lower case. `undefined` when the content type names none.
 */
export const parseContentType = (contentType: string) =>
  contentType.split(`;`)[0]?.trim().toLowerCase() || undefined

/**
 * What a server declares for bytes it has no type for, as GitHub does for any
 * binary file. `application/octet-stream` is also IANA's type for data of an
 * unknown type.
 */
const UNTYPED_MEDIA_TYPES: ReadonlySet<string> = new Set([
  `application/octet-stream`,
  `binary/octet-stream`,
])

/**
 * Whether a content type tells nothing of what its bytes are: it names no
 * media type, as an empty `Blob.type` does, or it names one that a server
 * declares for bytes it has no type for (`application/octet-stream`,
 * `binary/octet-stream`). Its parameters and its case are ignored.
 */
export const isUntypedContentType = (contentType: string) => {
  const mediaType = parseContentType(contentType)

  return mediaType === undefined || UNTYPED_MEDIA_TYPES.has(mediaType)
}
