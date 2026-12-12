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
