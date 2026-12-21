import type { FrameLocator, Locator, Page } from "@playwright/test"
import { waitForSettled } from "../tests/utils/pagination"
import { getReader } from "../tests/utils/reader"

type Box = { left: number; top: number; right: number; bottom: number }

/**
 * Whether any of an element is drawn inside the window, and inside each frame
 * around it. The page measures it: Playwright does not measure what is in the
 * frame of an XHTML document.
 */
export const isOnScreen = async (element: Locator) => {
  if ((await element.count()) === 0) return false

  return element.evaluate((element) => {
    let { left, top, right, bottom } = element.getBoundingClientRect()
    let view = element.ownerDocument.defaultView

    const isDrawnInView = () =>
      view !== null &&
      right - left >= 1 &&
      bottom - top >= 1 &&
      right >= 1 &&
      bottom >= 1 &&
      left <= view.innerWidth - 1 &&
      top <= view.innerHeight - 1

    if (!element.checkVisibility()) return false

    while (view?.frameElement) {
      if (!isDrawnInView()) return false

      const frameBox = view.frameElement.getBoundingClientRect()
      const scale = frameBox.width / view.frameElement.clientWidth

      left = frameBox.left + left * scale
      right = frameBox.left + right * scale
      top = frameBox.top + top * scale
      bottom = frameBox.top + bottom * scale
      view = view.frameElement.ownerDocument.defaultView
    }

    return isDrawnInView()
  })
}

/** Whether the window shows a text, in the app or in any document of the book. */
export const isTextOnScreen = async (page: Page, text: string | RegExp) => {
  for (const frame of page.frames()) {
    for (const element of await frame.getByText(text).all()) {
      if (await isOnScreen(element)) return true
    }
  }

  return false
}

/** Whether the window shows an `<img>` and the browser could draw it. */
export const isImageOnScreen = async (image: Locator) =>
  (await image.count()) === 1 &&
  (await isOnScreen(image)) &&
  (await image.evaluate((image: HTMLImageElement) =>
    image.decode().then(
      () => true,
      () => false,
    ),
  ))

/** The document of a spine item. A spine item that shows an error has none. */
export const getDocumentOfSpineItem = (
  page: Page,
  spineItemIndex = 0,
): FrameLocator =>
  page.locator(".spineItem").nth(spineItemIndex).frameLocator("iframe")

/** What the window shows of a spine item. */
export type SpineItemOnScreen = {
  index: number
  /** The part of its document, or of its image, inside the window. */
  box: Box
  /** The half of the window that it is in, if it is in one half only. */
  side: "left" | "right" | undefined
  numberOfPages: number
}

export type Screen = SpineItemOnScreen[]

/** The spine items on screen, from left to right. */
export const readScreen = async (page: Page): Promise<Screen> =>
  (await getReader(page)).evaluate((reader) => {
    const middleOfWindow = window.innerWidth / 2

    return reader.spineItemsManager.items
      .map((spineItem) => {
        const rendered =
          spineItem.renderer.getDocumentFrame() ?? spineItem.containerElement
        const { left, top, right, bottom } = rendered.getBoundingClientRect()
        const box = {
          left: Math.max(left, 0),
          top: Math.max(top, 0),
          right: Math.min(right, window.innerWidth),
          bottom: Math.min(bottom, window.innerHeight),
        }

        return {
          index: spineItem.index,
          box,
          side:
            box.right <= middleOfWindow + 1
              ? ("left" as const)
              : box.left >= middleOfWindow - 1
                ? ("right" as const)
                : undefined,
          numberOfPages: spineItem.pageGeometry.numberOfPages,
        }
      })
      .filter(
        ({ box }) => box.right - box.left >= 1 && box.bottom - box.top >= 1,
      )
      .sort((a, b) => a.box.left - b.box.left)
  })

export const turnPage = async (page: Page, direction: "left" | "right") => {
  await (await getReader(page)).evaluate((reader, direction) => {
    if (direction === "left") reader.navigation.turnLeft()
    else reader.navigation.turnRight()
  }, direction)
  await waitForSettled(page)
}

const readPagesShown = async (page: Page) =>
  (await getReader(page)).evaluate((reader) => {
    const { begin, end } = reader.pagination.state

    return [begin, end]
      .map(
        ({ spineItemIndex, pageIndexInSpineItem }) =>
          `${spineItemIndex}/${pageIndexInSpineItem}`,
      )
      .join()
  })

/**
 * Turns the pages of the book one way until a turn shows no new page, and
 * gives what each one showed, from the page the reader is on.
 */
export const turnAllPages = async (
  page: Page,
  direction: "left" | "right" = "right",
) => {
  const screens: Screen[] = []
  const pagesSeen = new Set<string>()

  for (
    let pagesShown = await readPagesShown(page);
    !pagesSeen.has(pagesShown);
    pagesShown = await readPagesShown(page)
  ) {
    pagesSeen.add(pagesShown)
    screens.push(await readScreen(page))
    await turnPage(page, direction)
  }

  return screens
}

/** The indexes of the spine items that each screen shows. */
export const getSpineItemIndexes = (screens: Screen[]) =>
  screens.map((screen) => screen.map(({ index }) => index))

/** The share of a part of the window, from 0 to 1, that is pure red. */
export const readShareOfRed = async (
  page: Page,
  { left, top, right, bottom }: Box,
) => {
  const screenshot = await page.screenshot({
    clip: { x: left, y: top, width: right - left, height: bottom - top },
  })

  return page.evaluate(async (screenshot) => {
    const image = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${screenshot}`)).blob(),
    )
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext("2d")

    if (!context) throw new Error("the browser gives no canvas to draw on")

    context.drawImage(image, 0, 0)

    const { data } = context.getImageData(0, 0, image.width, image.height)
    let numberOfRedPixels = 0

    for (let pixel = 0; pixel < data.length; pixel += 4) {
      const [red = 0, green = 0, blue = 0] = data.subarray(pixel, pixel + 3)

      if (red > 240 && green < 16 && blue < 16) numberOfRedPixels++
    }

    return numberOfRedPixels / (data.length / 4)
  }, screenshot.toString("base64"))
}
