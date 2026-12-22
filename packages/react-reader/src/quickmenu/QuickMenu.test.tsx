/* @vitest-environment happy-dom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { createReader, type Manifest } from "@prose-reader/core"
import { annotationsEnhancer } from "@prose-reader/enhancer-annotations"
import { galleryEnhancer } from "@prose-reader/enhancer-gallery"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { refitEnhancer } from "@prose-reader/enhancer-refit"
import { searchEnhancer } from "@prose-reader/enhancer-search"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { NEVER } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ReactReader } from "../ReactReader.tsx"
import { ReactReaderProvider } from "../ReactReaderProvider.tsx"
import { selectBottomBarTool } from "../tests/bottomBarTools.ts"

const ONE_PAGE_MANIFEST: Manifest = {
  filename: `comic`,
  mediaType: `application/epub+zip`,
  title: `comic`,
  renditionLayout: `pre-paginated`,
  renditionSpread: undefined,
  readingDirection: `ltr`,
  spineItems: [
    {
      id: `page-1`,
      href: `/page_1.jpg`,
      containerUri: `page_1.jpg`,
      index: 0,
      renditionLayout: `pre-paginated`,
      progressionWeight: 0,
    },
  ],
  items: [],
}

const createReaderWithEveryDialog = () =>
  refitEnhancer(
    galleryEnhancer(
      searchEnhancer(annotationsEnhancer(gesturesEnhancer(createReader))),
    ),
  )({
    manifest: ONE_PAGE_MANIFEST,
    getResource: () => NEVER,
    // The Viewport fit tool is disabled in the other mode.
    pageTurnMode: `scrollable`,
  })

describe(`QuickMenu`, () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  const onItemClick = vi.fn()

  const getItemsReported = () => onItemClick.mock.calls.map(([item]) => item)

  const getStateOfBarWithButton = (label: string) =>
    container
      .querySelector(`button[aria-label="${label}"]`)
      ?.closest(`[data-scope="presence"]`)
      ?.getAttribute(`data-state`)

  const getOpenDialogAndBars = () => {
    const openDialogs = [
      ...document.querySelectorAll(`[role="dialog"][data-state="open"]`),
    ]

    return {
      openDialogs: openDialogs.map(
        (dialog) => dialog.querySelector(`h2`)?.textContent,
      ),
      topBar: getStateOfBarWithButton(`Back`),
      bottomBar: getStateOfBarWithButton(`More tools`),
    }
  }

  const closeDialogWithButton = (label: string) =>
    act(async () => {
      const closeButton = [
        ...document.querySelectorAll<HTMLElement>(`[role="dialog"] button`),
      ].find((button) => button.textContent === label)

      if (!closeButton) throw new Error(`the dialog has no ${label} button`)

      closeButton.click()
    })

  beforeEach(async () => {
    onItemClick.mockClear()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement(`div`)
    document.body.appendChild(container)
    root = createRoot(container)

    await act(async () => {
      root.render(
        <ChakraProvider value={defaultSystem}>
          <ReactReaderProvider createReader={createReaderWithEveryDialog}>
            <ReactReader quickMenuOpen onItemClick={onItemClick} />
          </ReactReaderProvider>
        </ChakraProvider>,
      )
    })
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it.each([
    { settingsTool: `Font size`, itemsExpected: [] },
    { settingsTool: `Theme`, itemsExpected: [`theme`] },
    { settingsTool: `Layout`, itemsExpected: [`layout`] },
    { settingsTool: `Viewport fit`, itemsExpected: [] },
  ])(
    `hides its bars while the $settingsTool dialog is open, and shows them again once it closes`,
    async ({ settingsTool, itemsExpected }) => {
      const beforeTheDialog = getOpenDialogAndBars()
      await selectBottomBarTool(settingsTool)
      const withTheDialogOpen = getOpenDialogAndBars()
      await closeDialogWithButton(`Close`)

      expect({
        beforeTheDialog,
        withTheDialogOpen,
        onceTheDialogClosed: getOpenDialogAndBars(),
        itemsReported: getItemsReported(),
      }).toEqual({
        beforeTheDialog: { openDialogs: [], topBar: `open`, bottomBar: `open` },
        withTheDialogOpen: {
          openDialogs: [settingsTool],
          topBar: `closed`,
          bottomBar: `closed`,
        },
        onceTheDialogClosed: {
          openDialogs: [],
          topBar: `open`,
          bottomBar: `open`,
        },
        itemsReported: itemsExpected,
      })
    },
  )

  it.each([
    {
      tool: `Table of contents`,
      dialogTitle: `Table of Contents`,
      item: `toc`,
    },
    { tool: `Search`, dialogTitle: `Search`, item: `search` },
    { tool: `Bookmarks`, dialogTitle: `Annotations`, item: `bookmarks` },
    { tool: `Annotations`, dialogTitle: `Annotations`, item: `annotations` },
    { tool: `Gallery`, dialogTitle: `Gallery`, item: `gallery` },
    { tool: `Help`, dialogTitle: `Help`, item: `help` },
  ])(
    `keeps its bars behind the dialog that $tool opens, which changes nothing on the page`,
    async ({ tool, dialogTitle, item }) => {
      await selectBottomBarTool(tool)
      const withTheDialogOpen = getOpenDialogAndBars()
      await closeDialogWithButton(`Cancel`)

      expect({
        withTheDialogOpen,
        onceTheDialogClosed: getOpenDialogAndBars(),
        itemsReported: getItemsReported(),
      }).toEqual({
        withTheDialogOpen: {
          openDialogs: [dialogTitle],
          topBar: `open`,
          bottomBar: `open`,
        },
        onceTheDialogClosed: {
          openDialogs: [],
          topBar: `open`,
          bottomBar: `open`,
        },
        itemsReported: [item],
      })
    },
  )

  it.each([
    { tool: `Bookmarks`, tab: `Bookmarks` },
    { tool: `Annotations`, tab: `Annotations` },
  ])(
    `opens the annotations on the $tab tab with the $tool tool`,
    async ({ tool, tab }) => {
      await selectBottomBarTool(tool)

      expect(
        document.querySelector(`[role="tab"][aria-selected="true"]`)
          ?.textContent,
      ).toBe(tab)
    },
  )

  it.each([
    { button: `Back`, item: `back` },
    { button: `More`, item: `more` },
  ])(
    `reports its $button button to the app, and opens no dialog`,
    async ({ button, item }) => {
      await selectBottomBarTool(button)

      expect({
        itemsReported: getItemsReported(),
        openDialogs: getOpenDialogAndBars().openDialogs,
      }).toEqual({ itemsReported: [item], openDialogs: [] })
    },
  )
})
