import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import "./index.css"
import { DEMO_READER_PATH } from "../constants"
import { Provider } from "./components/ui/provider"
import { DemoRoutes } from "./DemoRoutes"

const container = document.getElementById("root")

if (!container) {
  throw new Error(`Unable to find the app container`)
}

/**
 * demo/reader.html is served for every path under `DEMO_READER_PATH`, the
 * router's basename. The website's pages, the demo's page among them, are
 * pages of their own, so a link to one is a plain anchor, not a route.
 */
createRoot(container).render(
  <StrictMode>
    <BrowserRouter basename={DEMO_READER_PATH}>
      <Provider>
        <DemoRoutes />
      </Provider>
    </BrowserRouter>
  </StrictMode>,
)

if (import.meta.env.DEV) {
  const script = document.createElement("script")
  script.src = "//unpkg.com/react-scan/dist/auto.global.js"
  script.async = true

  document.head.appendChild(script)
}
