import {
  expect,
  type JSHandle,
  type Locator,
  type Page,
} from "@playwright/test"
import { getReader, type SettingsSentIntoPage } from "./reader"

/** An element's box as the page renders it, and the window it is drawn in. */
type BoxInWindow = {
  box: { top: number; right: number; bottom: number; left: number }
  window: { width: number; height: number }
}

/** Whether any of a box is inside the window: one touching its edge is not. */
const isBoxOnScreen = ({ box, window }: BoxInWindow) =>
  box.bottom > 0 &&
  box.top < window.height &&
  box.right > 0 &&
  box.left < window.width

/**
 * Each spine item's load status and container box, with whether the layout is
 * current, all read in one go. Given settings, it updates them first, in the
 * same task as the read.
 */
const readSpineItemBoxes = async (
  page: Page,
  settingsToUpdateFirst?: SettingsSentIntoPage,
) => {
  const { isLayoutCurrent, spineItems } = await (
    await getReader(page)
  ).evaluate((reader, settings) => {
    if (settings) reader.settings.update(settings)

    return {
      isLayoutCurrent: reader.spine.isLayoutCurrent(),
      spineItems: reader.spineItemsManager.items.map((spineItem) => {
        const { top, right, bottom, left } =
          spineItem.containerElement.getBoundingClientRect()

        return {
          index: spineItem.index,
          loadStatus: spineItem.value.loadStatus,
          box: { top, right, bottom, left },
          window: { width: window.innerWidth, height: window.innerHeight },
        }
      }),
    }
  }, settingsToUpdateFirst)

  return {
    isLayoutCurrent,
    spineItems: spineItems.map(({ index, loadStatus, ...boxInWindow }) => ({
      index,
      loadStatus,
      isOnScreen: isBoxOnScreen(boxInWindow),
    })),
  }
}

/**
 * Each spine item's load status, and whether any of its container is on
 * screen as the page renders it: what a zoom, a scroll or any other transform
 * shows. With them, whether the layout is current: until it is, a pending
 * layout can still move the containers. All are read in one go, so they
 * describe the same moment.
 */
export const getSpineItemsOnScreen = (page: Page) => readSpineItemBoxes(page)

/**
 * Updates settings, and reads what `getSpineItemsOnScreen` does in the same
 * task: what the update leaves on screen, before the reader has laid out for
 * it.
 */
export const updateSettingsAndGetSpineItemsOnScreen = (
  page: Page,
  settings: SettingsSentIntoPage,
) => readSpineItemBoxes(page, settings)

/** The indexes of the spine items any of whose container is on screen. */
export const getSpineItemIndexesOnScreen = async (page: Page) =>
  (await getSpineItemsOnScreen(page)).spineItems
    .filter(({ isOnScreen }) => isOnScreen)
    .map(({ index }) => index)

/**
 * Waits until the spine items whose document is loaded are exactly the ones on
 * screen, with none loading or unloading and the layout current: what a reader
 * that preloads none around them ends on. A failure names the spine items on
 * screen but not loaded, and the ones loaded off screen.
 */
export const expectLoadedSpineItemsToBeTheOnesOnScreen = async (page: Page) => {
  await expect
    .poll(async () => {
      const { isLayoutCurrent, spineItems } = await getSpineItemsOnScreen(page)
      const indexesWhere = (
        isMatching: (spineItem: (typeof spineItems)[number]) => boolean,
      ) => spineItems.filter(isMatching).map(({ index }) => index)

      return {
        onScreenButNotLoaded: indexesWhere(
          ({ isOnScreen, loadStatus }) => isOnScreen && loadStatus !== "loaded",
        ),
        loadedButOffScreen: indexesWhere(
          ({ isOnScreen, loadStatus }) =>
            !isOnScreen && loadStatus === "loaded",
        ),
        loadingOrUnloading: indexesWhere(
          ({ loadStatus }) =>
            loadStatus === "loading" || loadStatus === "unloading",
        ),
        isLayoutCurrent,
      }
    })
    .toEqual({
      onScreenButNotLoaded: [],
      loadedButOffScreen: [],
      loadingOrUnloading: [],
      isLayoutCurrent: true,
    })
}

/**
 * Records from now on each spine item that starts unloading while any of its
 * container is on screen: a chapter the reader blanks in view. Resolves to a
 * function that gives their indexes so far, in order.
 */
export const recordSpineItemsUnloadedOnScreen = async (page: Page) => {
  const unloadsRecordedInPage = await (await getReader(page)).evaluateHandle(
    (reader) => {
      const unloads: ({ index: number } & BoxInWindow)[] = []

      reader.spineItemsObserver.itemLoadStatusChange$.subscribe(
        ({ item, loadStatus }) => {
          if (loadStatus !== "unloading") return

          const { top, right, bottom, left } =
            item.containerElement.getBoundingClientRect()

          unloads.push({
            index: item.index,
            box: { top, right, bottom, left },
            window: { width: window.innerWidth, height: window.innerHeight },
          })
        },
      )

      return unloads
    },
  )

  return async () =>
    (await unloadsRecordedInPage.jsonValue())
      .filter((unload) => isBoxOnScreen(unload))
      .map(({ index }) => index)
}

/**
 * Where the exact position a cfi points to is in the window, with the
 * window's size, or why it has none.
 */
export const readCfiPositionInWindow = async (page: Page, cfi: string) =>
  (await getReader(page)).evaluate((reader, cfi) => {
    const { node, offset } = reader.cfi.resolveCfi(reader.cfi.parseCfi(cfi))

    if (!node) return "cfi did not resolve to a node"

    const frame = node.ownerDocument?.defaultView?.frameElement

    if (!frame || !node.ownerDocument) return "node is not inside a frame"

    const range = node.ownerDocument.createRange()

    if (node.nodeType === Node.TEXT_NODE) {
      const start = Math.min(offset ?? 0, node.textContent?.length ?? 0)
      range.setStart(node, start)
      range.setEnd(node, Math.min(start + 1, node.textContent?.length ?? 0))
    } else {
      range.selectNodeContents(node)
    }

    const rect = range.getBoundingClientRect()
    const frameRect = frame.getBoundingClientRect()

    return {
      x: frameRect.left + rect.left,
      y: frameRect.top + rect.top,
      window: { width: window.innerWidth, height: window.innerHeight },
    }
  }, cfi)

/**
 * Whether the exact position a cfi points to is inside the window, so a
 * restored page is judged by where the anchored character ended up rather
 * than by whichever element happens to contain it.
 */
export const isCfiPositionVisible = async (page: Page, cfi: string) => {
  const position = await readCfiPositionInWindow(page, cfi)

  if (typeof position === "string") return position

  const { x, y, window } = position

  return x >= 0 && x < window.width && y >= 0 && y < window.height
}

/**
 * Expects a box of the page, such as the first box of a highlight, to cover
 * the exact position a cfi points to.
 */
export const expectBoxToCoverCfiPosition = async (
  page: Page,
  box: Locator,
  cfi: string,
) => {
  await expect(box).toBeVisible()

  const position = await readCfiPositionInWindow(page, cfi)
  const boxInWindow = await box.boundingBox()

  if (typeof position === "string") throw new Error(position)

  expect(
    boxInWindow &&
      position.x > boxInWindow.x - 1 &&
      position.x < boxInWindow.x + boxInWindow.width &&
      position.y > boxInWindow.y - 1 &&
      position.y < boxInWindow.y + boxInWindow.height,
    `whether the box, at ${JSON.stringify(boxInWindow)}, covers the position of the cfi, at ${JSON.stringify(position)}`,
  ).toBe(true)
}

/**
 * The offset of the first code unit of a text with a box on screen, in the
 * order of the text. Each code unit is measured on its own. `undefined` when
 * none has such a box.
 *
 * A box with no area counts only with `countsBoxWithNoArea`, which a text of
 * empty lines needs. White space collapsed between two lines has such a box
 * too.
 *
 * Use it for text of one code unit per character: a browser can give the
 * box of a longer character to its last code unit.
 */
export const readOffsetOfFirstCodeUnitOnScreen = async (
  text: JSHandle<Node>,
  { countsBoxWithNoArea = false }: { countsBoxWithNoArea?: boolean } = {},
) => {
  const { boxesOfCodeUnits, windowSize } = await text.evaluate((text) => {
    if (text.nodeType !== Node.TEXT_NODE) {
      throw new Error("the node to measure is not a text")
    }

    const frame = text.ownerDocument?.defaultView?.frameElement
    const range = text.ownerDocument?.createRange()

    if (!frame || !range) throw new Error("the text is not inside a frame")

    const frameRect = frame.getBoundingClientRect()

    return {
      windowSize: { width: window.innerWidth, height: window.innerHeight },
      boxesOfCodeUnits: Array.from(
        { length: text.textContent?.length ?? 0 },
        (_, offset) => {
          range.setStart(text, offset)
          range.setEnd(text, offset + 1)

          return Array.from(range.getClientRects()).map((rect) => ({
            top: frameRect.top + rect.top,
            right: frameRect.left + rect.right,
            bottom: frameRect.top + rect.bottom,
            left: frameRect.left + rect.left,
          }))
        },
      ),
    }
  })
  const hasArea = (box: BoxInWindow["box"]) =>
    box.right > box.left && box.bottom > box.top
  const offset = boxesOfCodeUnits.findIndex((boxes) =>
    boxes.some(
      (box) =>
        (countsBoxWithNoArea || hasArea(box)) &&
        isBoxOnScreen({ box, window: windowSize }),
    ),
  )

  return offset === -1 ? undefined : offset
}

/** Whether the start of an element of a spine item is inside the window. */
export const isElementStartOnScreen = async (
  page: Page,
  spineItemIndex: number,
  id: string,
) =>
  (await getReader(page)).evaluate(
    (reader, { spineItemIndex, id }) => {
      const spineItem = reader.spineItemsManager.get(spineItemIndex)
      const element = spineItem?.loadedDocument?.getElementById(id)
      const frame = spineItem?.renderer.getDocumentFrame()

      if (!frame || !element) return `no #${id} in a loaded document`

      const rect = element.getBoundingClientRect()
      const frameRect = frame.getBoundingClientRect()
      const x = frameRect.left + rect.left
      const y = frameRect.top + rect.top

      return x >= 0 && x < window.innerWidth && y >= 0 && y < window.innerHeight
    },
    { spineItemIndex, id },
  )

/**
 * Where the text of the page the view begins with lies in the window. Its top
 * and bottom are those of its document's body, whose content box the layout
 * fits between the page margins. Its left and right are those of the lines of
 * text on screen, since the box of the body spans every column of the
 * document: a line can stop short of the right edge of its column, never pass
 * it.
 */
export const readTextBoxOfBeginPage = async (page: Page) =>
  (await getReader(page)).evaluate((reader) => {
    const spineItemIndex = reader.pagination.state.begin.spineItemIndex
    const frame =
      spineItemIndex === undefined
        ? undefined
        : reader.spineItemsManager
            .get(spineItemIndex)
            ?.renderer.getDocumentFrame()
    const frameDocument = frame?.contentDocument
    const body = frameDocument?.body

    if (!frame || !frameDocument || !body) {
      throw new Error("the page has no document")
    }

    const frameBox = frame.getBoundingClientRect()
    const bodyBox = body.getBoundingClientRect()
    const textNodes = frameDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    const range = frameDocument.createRange()
    let leftOfLinesOnScreen = Number.POSITIVE_INFINITY
    let rightOfLinesOnScreen = Number.NEGATIVE_INFINITY

    for (
      let textNode = textNodes.nextNode();
      textNode;
      textNode = textNodes.nextNode()
    ) {
      if (!textNode.textContent?.trim()) continue

      range.selectNodeContents(textNode)

      for (const line of range.getClientRects()) {
        const left = frameBox.left + line.left
        const right = frameBox.left + line.right
        const isOnScreen =
          line.width > 0 && right > 0 && left < window.innerWidth

        if (!isOnScreen) continue

        leftOfLinesOnScreen = Math.min(leftOfLinesOnScreen, left)
        rightOfLinesOnScreen = Math.max(rightOfLinesOnScreen, right)
      }
    }

    if (!Number.isFinite(leftOfLinesOnScreen)) {
      throw new Error("no line of text is on screen")
    }

    return {
      top: frameBox.top + bodyBox.top,
      right: rightOfLinesOnScreen,
      bottom: frameBox.top + bodyBox.bottom,
      left: leftOfLinesOnScreen,
    }
  })
