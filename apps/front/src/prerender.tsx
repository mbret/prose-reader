import type { ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { AlternativesPage } from "./alternatives/AlternativesPage.tsx"
import { FeaturesPage } from "./features/FeaturesPage.tsx"
import { Landing } from "./landing/Landing.tsx"

/**
 * The pages that the build writes as HTML, by their file in `dist`, so that
 * search engines and AI crawlers that run no JavaScript read their content.
 */
const prerenderedPages: Record<string, ReactNode> = {
  "index.html": <Landing />,
  "features.html": <FeaturesPage />,
  "alternatives.html": <AlternativesPage />,
}

/**
 * Renders each page for `scripts/prerender.mjs`. Emotion writes the styles of
 * each element in a `<style>` tag beside it. In the browser, emotion moves
 * these tags to the head before React renders the page again.
 */
export const prerenderPages = () =>
  Object.entries(prerenderedPages).map(([file, page]) => ({
    file,
    html: renderToString(page),
  }))
