import { expect, type Locator } from "@playwright/test"
import {
  locateSpineItemFrame,
  locateSpineItems,
  waitForSpineItemReady,
} from "../utils"
import { test } from "../utils/test"

/**
 * A page laid out as OCR software writes a scan: it draws its text, then a
 * JBIG2 scan over the whole page, white with a black square on the middle
 * half of each side (`tools/build_scanned_page_pdf.py` builds it). pdf.js
 * draws a JBIG2 image only with the decoders it loads from `wasmUrl`; without
 * them the page shows the text the scan hides.
 */

const url = "http://localhost:3333/tests/pdf/index.html?file=scanned-page.pdf"

/**
 * The darkest gray, from 0 for black to 255 for white, that the page's canvas
 * shows in a region given in fractions of the canvas.
 */
const readDarkestGrayOfCanvasRegion = (
  canvas: Locator,
  region: { left: number; top: number; right: number; bottom: number },
) =>
  canvas.evaluate((canvasElement, { left, top, right, bottom }) => {
    if (!(canvasElement instanceof HTMLCanvasElement)) {
      throw new Error(`The page is not drawn on a canvas`)
    }

    const context = canvasElement.getContext(`2d`)

    if (!context) throw new Error(`The page canvas has no 2d context`)

    const { width, height } = canvasElement
    const { data } = context.getImageData(
      Math.floor(left * width),
      Math.floor(top * height),
      Math.max(1, Math.floor((right - left) * width)),
      Math.max(1, Math.floor((bottom - top) * height)),
    )
    let darkestGray = 255

    for (let index = 0; index < data.length; index += 4) {
      const gray =
        ((data[index] ?? 255) +
          (data[index + 1] ?? 255) +
          (data[index + 2] ?? 255)) /
        3

      darkestGray = Math.min(darkestGray, gray)
    }

    return darkestGray
  }, region)

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 600 })
  await page.goto(url)
  await waitForSpineItemReady(page, [0])
})

test("draws the scan of a scanned page over the text it carries", async ({
  page,
}) => {
  const [pageElement] = await locateSpineItems({ page, indexes: [0] })

  if (!pageElement) throw new Error(`The page has no spine item`)

  const canvas = pageElement.locator(`canvas`)

  // the black square of the scan, at the middle of the page
  await expect
    .poll(() =>
      readDarkestGrayOfCanvasRegion(canvas, {
        left: 0.45,
        top: 0.45,
        right: 0.55,
        bottom: 0.55,
      }),
    )
    .toBeLessThan(64)

  // the text the scan hides, near the top of the page, is white
  expect(
    await readDarkestGrayOfCanvasRegion(canvas, {
      left: 0.05,
      top: 0.05,
      right: 0.95,
      bottom: 0.2,
    }),
  ).toBeGreaterThan(192)

  // and the text layer still holds that text, to select and search it
  const frame = await locateSpineItemFrame(page, 0)

  await expect(frame.contentFrame().locator(`body`)).toContainText(
    `Text under the scan`,
  )
})
