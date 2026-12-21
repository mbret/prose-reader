import path from "node:path"
import babel from "@rolldown/plugin-babel"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { type Connect, defineConfig, type Plugin } from "vite"
import { VitePWA } from "vite-plugin-pwa"
import { viteStaticCopy } from "vite-plugin-static-copy"
import svgr from "vite-plugin-svgr"
import { DEMO_READER_PATH } from "./src/constants.ts"

/**
 * The demo's reader, demo/reader.html, answers every path under
 * `DEMO_READER_PATH`. vercel.json routes the pages the same way in
 * production, where 404.html answers every other path; here those paths get
 * an empty 404.
 */
const serveDemoReaderPage = (): Plugin => {
  const rewriteDemoReaderNavigation: Connect.NextHandleFunction = (
    request,
    _response,
    next,
  ) => {
    const pathname = request.url?.split("?")[0] ?? "/"
    const isDemoReaderPath =
      pathname === DEMO_READER_PATH ||
      pathname.startsWith(`${DEMO_READER_PATH}/`)

    if (isDemoReaderPath && request.headers.accept?.includes("text/html")) {
      request.url = "/demo/reader.html"
    }

    next()
  }

  return {
    name: "prose-reader-front:serve-demo-reader-page",
    configureServer: (server) => {
      server.middlewares.use(rewriteDemoReaderNavigation)
    },
    configurePreviewServer: (server) => {
      server.middlewares.use(rewriteDemoReaderNavigation)
    },
  }
}

export default defineConfig(({ mode }) => ({
  appType: "mpa",
  build: {
    sourcemap: true,
    minify: mode !== "development",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: "index.html",
        features: "features.html",
        alternatives: "alternatives.html",
        demo: "demo.html",
        demoReader: "demo/reader.html",
        notFound: "404.html",
      },
    },
  },
  /**
   * sax, the XML parser of the archive reader and the streamer, reads
   * `require("stream").Stream`, which browsers do not have.
   */
  resolve: {
    alias: {
      stream: path.resolve(import.meta.dirname, "./stream-shim.js"),
    },
  },
  plugins: [
    serveDemoReaderPage(),
    /**
     * The service worker streams the demo books. It is registered at the root
     * scope so that its `/streamer` routes stay reachable from the `/demo`
     * pages.
     */
    VitePWA({
      base: "/",
      minify: false,
      injectRegister: false,
      strategies: "injectManifest",
      manifest: false,
      injectManifest: {
        injectionPoint: undefined,
        /**
         * The built worker is registered as a classic script, which cannot
         * hold the `import.meta` of an ES module, such as zip.js's.
         */
        rollupFormat: "iife",
      },
      srcDir: "src/demo/serviceWorker",
      filename: "service-worker.ts",
      ...(mode === "development" && {
        devOptions: {
          enabled: true,
        },
      }),
    }),
    /**
     * pdf.js decodes JBIG2, CCITT fax and JPEG 2000 images, which scanned PDFs
     * hold, only with the decoders it loads from its `wasmUrl`,
     * `/pdfjs-dist/wasm/` here.
     */
    viteStaticCopy({
      targets: [
        {
          src: "node_modules/pdfjs-dist/wasm/*",
          dest: "pdfjs-dist/wasm",
          rename: { stripBase: true },
        },
      ],
    }),
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
    svgr({}),
  ],
}))
