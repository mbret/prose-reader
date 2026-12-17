import "@fontsource-variable/geist"
import "@fontsource-variable/geist-mono"
import "@fontsource-variable/literata/opsz.css"
import { type ReactNode, StrictMode } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

/**
 * Renders a page of the website into its document's #root, in the landing
 * page's fonts. Every page but the demo uses it; the demo has a look of its
 * own.
 *
 * A build writes some pages into #root as HTML, from `src/prerender.tsx`.
 * React renders the page again over that HTML instead of hydrating it, so a
 * component may render differently in the browser.
 *
 * The page renders before the document finishes loading, so that the browser
 * finds the section a URL's fragment names, as in `/features#formats`, and
 * scrolls to it. A render that React schedules for later can come after the
 * browser's last try, and the page then opens at the top.
 */
export const renderPage = (page: ReactNode) => {
  const container = document.getElementById("root")

  if (!container) {
    throw new Error(`Unable to find the page container`)
  }

  const root = createRoot(container)

  flushSync(function renderPageBeforeTheDocumentLoads() {
    root.render(<StrictMode>{page}</StrictMode>)
  })
}
