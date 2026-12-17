/**
 * Writes the pages of `src/prerender.tsx` as HTML into the pages that
 * `vite build` made in `dist`. Runs after `vite build`.
 */
import { readFile, rm, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { build } from "vite"

const appDirectory = fileURLToPath(new URL("..", import.meta.url))
const pagesDirectory = new URL("../dist/", import.meta.url)
const rendererDirectory = new URL("../dist-ssr/", import.meta.url)
const emptyPageContainer = '<div id="root"></div>'

await build({
  root: appDirectory,
  logLevel: "warn",
  build: {
    ssr: "src/prerender.tsx",
    outDir: fileURLToPath(rendererDirectory),
    minify: false,
  },
})

const { prerenderPages } = await import(
  new URL("prerender.js", rendererDirectory).href
)

for (const { file, html } of prerenderPages()) {
  const pageUrl = new URL(file, pagesDirectory)
  const page = await readFile(pageUrl, "utf8")
  const containerCount = page.split(emptyPageContainer).length - 1

  if (containerCount !== 1) {
    throw new Error(
      `Expected ${emptyPageContainer} once in dist/${file}, found it ${containerCount} times`,
    )
  }

  /**
   * A function inserts the HTML as it is: a replacement string would read a
   * `$&` or a `$'` in the page as a pattern.
   */
  const pageWithContent = page.replace(
    emptyPageContainer,
    function pageContainerWithContent() {
      return `<div id="root">${html}</div>`
    },
  )

  await writeFile(pageUrl, pageWithContent)
}

await rm(rendererDirectory, { recursive: true, force: true })
