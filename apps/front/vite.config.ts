import path from "node:path"
import babel from "@rolldown/plugin-babel"
import replace from "@rollup/plugin-replace"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { type Connect, defineConfig, type Plugin } from "vite"
import { VitePWA } from "vite-plugin-pwa"
import svgr from "vite-plugin-svgr"
import { DEMO_BASE_PATH } from "./src/constants.ts"

/**
 * The demo, demo.html, answers every path under `DEMO_BASE_PATH`. vercel.json
 * routes the pages the same way in production, where 404.html answers every
 * other path; here those paths get an empty 404.
 */
const serveDemoPage = (): Plugin => {
  const rewriteDemoNavigation: Connect.NextHandleFunction = (
    request,
    _response,
    next,
  ) => {
    const pathname = request.url?.split("?")[0] ?? "/"
    const isDemoPath =
      pathname === DEMO_BASE_PATH || pathname.startsWith(`${DEMO_BASE_PATH}/`)

    if (isDemoPath && request.headers.accept?.includes("text/html")) {
      request.url = "/demo.html"
    }

    next()
  }

  return {
    name: "prose-reader-front:serve-demo-page",
    configureServer: (server) => {
      server.middlewares.use(rewriteDemoNavigation)
    },
    configurePreviewServer: (server) => {
      server.middlewares.use(rewriteDemoNavigation)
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
        notFound: "404.html",
      },
    },
  },
  /**
   * require('events') uses package events which is a web polyfill
   */
  resolve: {
    alias: {
      stream: path.resolve(import.meta.dirname, "./stream-shim.js"),
    },
  },
  plugins: [
    serveDemoPage(),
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
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
    svgr({}),
    replace({
      // fix for util/util.js
      "process.env.NODE_DEBUG": false,
      preventAssignment: true,
    }) as Plugin,
  ],
}))
