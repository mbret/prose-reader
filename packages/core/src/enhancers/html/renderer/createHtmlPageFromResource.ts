import type { Manifest } from "@prose-reader/shared"
import {
  detectMimeTypeFromUrl,
  escapeXmlAttributeValue,
  escapeXmlText,
  getUriBasename,
  parseContentType,
} from "@prose-reader/shared"

/**
 * Raster images we wrap into a generated html page (viewport metadata,
 * sizing). Shared with the transform decision in `attachFrameSrc`: a type
 * gated in only one of the two places would reach the frame as a raw image
 * blob without viewport metadata and lay out incorrectly.
 */
export const IMAGE_MEDIA_TYPES_REQUIRING_TRANSFORM = [
  `image/jpg`,
  `image/jpeg`,
  `image/png`,
  `image/webp`,
  `image/avif`,
]

export const getMediaTypeOfItemResource = (
  resourceResponse: Response,
  item: Manifest[`spineItems`][number],
) =>
  parseContentType(resourceResponse.headers.get(`Content-Type`) ?? ``) ??
  detectMimeTypeFromUrl(item.href)

const getCharsetOfByteOrderMark = (bytes: Uint8Array) => {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return `utf-8`
  }

  if (bytes[0] === 0xfe && bytes[1] === 0xff) return `utf-16be`

  if (bytes[0] === 0xff && bytes[1] === 0xfe) return `utf-16le`

  return undefined
}

/**
 * The text of the bytes of a resource: in the charset of their byte order
 * mark, else in the one their content type declares, else in UTF-8, as for
 * a charset the browser does not know.
 *
 * A browser that loads a document also reads the charset the document
 * declares in itself, in a `meta` element or an XML declaration. This does
 * not.
 */
export const decodeBytesOfContentType = (
  bytes: ArrayBuffer,
  contentType: string,
) => {
  const charset =
    getCharsetOfByteOrderMark(new Uint8Array(bytes)) ??
    /;\s*charset\s*=\s*"?([^";]+)/i.exec(contentType)?.[1]?.trim()

  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

/**
 * The page of a plain text file. It declares no language: the file says
 * nothing about its own, and a wrong one makes a screen reader or a voice read
 * the text with the rules of another language.
 */
const createHtmlPageOfPlainText = ({
  text,
  escapedTitle,
}: {
  text: string
  escapedTitle: string
}) => `
        <!DOCTYPE html>
        <html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
          <head>
            <title>${escapedTitle}</title>
            <style>
              pre {
                white-space: pre;
                white-space: pre-wrap;
                word-wrap: break-word;
              }
            </style>
          </head>
          <body>
            <pre>${escapeXmlText(text)}</pre>
          </body>
        </html>
      `

/**
 * Document is application/xhtml+xml
 * @todo move this into a enhancer
 * @todo only keep a very basic default one which just put the resource as <media> inside html page
 * @todo use the core default one as last resort if the pipe does not return an html document
 */
export const createHtmlPageFromResource = async (
  resourceResponse: Response,
  item: Manifest[`spineItems`][number],
): Promise<Blob> => {
  const mediaTypeOfResource = getMediaTypeOfItemResource(resourceResponse, item)

  /**
   * The page has nothing to say about the file but its name, as the document
   * a browser makes for an image it opens has. A screen reader names the page
   * and the image with it rather than with their blob url.
   */
  const fileNameOfItem = escapeXmlAttributeValue(
    getUriBasename(item.containerUri),
  )

  if (
    IMAGE_MEDIA_TYPES_REQUIRING_TRANSFORM.some(
      (mediaType) => mediaType === mediaTypeOfResource,
    )
  ) {
    const blob = await resourceResponse.blob()
    const objectUrl = URL.createObjectURL(blob)
    const bitmap = await createImageBitmap(blob)
    const { width, height } = { width: bitmap.width, height: bitmap.height }
    bitmap.close()

    return new Blob(
      [
        `
        <html>
          <head>
            <title>${fileNameOfItem}</title>
            ${item.renditionLayout === `pre-paginated` ? `<meta name="viewport" content="width=${width}, height=${height}">` : ``}
          </head>
          <body style="margin: 0px;">
             <img
               src="${objectUrl}"
               alt="${fileNameOfItem}"
               style="max-width:100%;height:100%;object-fit:contain;display:block;"
             >
          </body>
        </html>
          `,
      ],
      { type: "text/html" },
    )
  }

  if (mediaTypeOfResource === `text/plain`) {
    const text = decodeBytesOfContentType(
      await resourceResponse.arrayBuffer(),
      resourceResponse.headers.get(`Content-Type`) ?? ``,
    )

    // A page with no charset is read in the charset of the page of the app.
    return new Blob(
      [createHtmlPageOfPlainText({ text, escapedTitle: fileNameOfItem })],
      {
        type: `text/html;charset=utf-8`,
      },
    )
  }

  return await resourceResponse.blob()
}
