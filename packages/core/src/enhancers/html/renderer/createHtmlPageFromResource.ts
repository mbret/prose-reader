import type { Manifest } from "@prose-reader/shared"
import { detectMimeTypeFromUrl, parseContentType } from "@prose-reader/shared"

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

/**
 * The media type of the resource of an item: the one its response declares,
 * else the one the extension of the item registers.
 */
export const getMediaTypeOfItemResource = (
  resourceResponse: Response,
  item: Manifest[`spineItems`][number],
) =>
  parseContentType(resourceResponse.headers.get(`Content-Type`) ?? ``) ??
  detectMimeTypeFromUrl(item.href)

/**
 * The text of a resource, read in the charset its content type declares, or
 * as UTF-8 when it declares none, or one the browser does not know.
 * `Response.text()` reads every body as UTF-8, whatever its charset.
 */
export const readTextOfResource = async (resourceResponse: Response) => {
  const charset = /;\s*charset\s*=\s*"?([^";]+)/i
    .exec(resourceResponse.headers.get(`Content-Type`) ?? ``)?.[1]
    ?.trim()
  const bytes = await resourceResponse.arrayBuffer()

  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

/** The HTML page that a text file is shown as. */
export const createHtmlPageOfPlainText = (text: string) => `
        <!DOCTYPE html>
        <html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
          <head>
            <style>
              pre {
                white-space: pre;
                white-space: pre-wrap;
                word-wrap: break-word;
              }
            </style>
          </head>
          <body>
            <pre>${text}</pre>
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
  resourceResponse: Response | string,
  item: Manifest[`spineItems`][number],
): Promise<Blob> => {
  if (typeof resourceResponse === "string") {
    return new Blob([resourceResponse], { type: "text/html" })
  }

  const contentType = getMediaTypeOfItemResource(resourceResponse, item)

  if (
    IMAGE_MEDIA_TYPES_REQUIRING_TRANSFORM.some((mime) => mime === contentType)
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
            ${item.renditionLayout === `pre-paginated` ? `<meta name="viewport" content="width=${width}, height=${height}">` : ``}
          </head>
          <body style="margin: 0px;" tab-index="-1;">
             <img
               src="${objectUrl}"
               style="max-width:100%;height:100%;object-fit:contain;display:block;"
             >
          </body>
        </html>
          `,
      ],
      { type: "text/html" },
    )
  }

  if (contentType === `text/plain`) {
    return new Blob(
      [createHtmlPageOfPlainText(await readTextOfResource(resourceResponse))],
      { type: "text/html" },
    )
  }

  return await resourceResponse.blob()
}
