import type { Page } from "@playwright/test"

export const url =
  "http://localhost:3333/tests/bookmarks/react-reader/index.html"
export const windowSize = { width: 600, height: 800 }
export const marker = '[role="img"][aria-label="Bookmarked page"]'

/** Bookmarks the page the reader shows, or removes its bookmarks. */
export const tapTopRightCorner = (page: Page) =>
  page.mouse.click(windowSize.width - 10, 10)
