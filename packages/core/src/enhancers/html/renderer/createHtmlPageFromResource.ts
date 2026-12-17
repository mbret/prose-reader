import type { Manifest } from "@prose-reader/shared"
import {
  detectMimeTypeFromUrl,
  escapeXmlAttributeValue,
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

  const contentType =
    parseContentType(resourceResponse.headers.get(`Content-Type`) || ``) ||
    detectMimeTypeFromUrl(item.href)

  /**
   * The page has nothing to say about the file but its name, as the document
   * a browser makes for an image it opens has. A screen reader names the page
   * and the image with it rather than with their blob url.
   */
  const fileNameOfItem = escapeXmlAttributeValue(
    getUriBasename(item.containerUri),
  )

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
            <title>${fileNameOfItem}</title>
            ${item.renditionLayout === `pre-paginated` ? `<meta name="viewport" content="width=${width}, height=${height}">` : ``}
          </head>
          <body style="margin: 0px;" tab-index="-1;">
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

  if ([`text/plain`].some((mime) => mime === contentType)) {
    const data = await resourceResponse.text()

    return new Blob(
      [
        `
        <!DOCTYPE html>
        <html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
          <head>
            <title>${fileNameOfItem}</title>
            <style>
              pre {
                white-space: pre;
                white-space: pre-wrap;
                word-wrap: break-word;
              }
            </style>
          </head>
          <body>
            <pre>${data}</pre>
          </body>
        </html>
      `,
      ],
      { type: "text/html" },
    )
  }

  return await resourceResponse.blob()
}
