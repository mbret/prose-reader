import { resolve } from "node:path"
import babel from "@rolldown/plugin-babel"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import externals from "rollup-plugin-node-externals"
import { defineConfig, type Plugin } from "vite"

// @prose-reader/cbz ships an enhancer without the `enhancer-` prefix.
const enhancerPackagePattern = /^@prose-reader\/(enhancer-|cbz(\/|$))/

/**
 * The enhancers are optional peers, so the bundle must not import them at
 * runtime. The build resolves only the imports that stay after the types are
 * removed, so an `import type` passes.
 */
const rejectRuntimeEnhancerImports = (): Plugin => ({
  name: "reject-runtime-enhancer-imports",
  apply: "build",
  resolveId: {
    // rollup-plugin-node-externals resolves a peer as external, which ends
    // the resolution: this hook must run before it.
    order: "pre",
    handler(source, importer) {
      if (enhancerPackagePattern.test(source)) {
        this.error(
          `${importer} imports ${source} at runtime. Use \`import type\` for enhancer packages, or reach their behavior through the reader instance.`,
        )
      }

      return null
    },
  },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  build: {
    lib: {
      entry: resolve(import.meta.dirname, "src/index.ts"),
      fileName: `index`,
      // ES modules only, no UMD (see config/vite-lib.mts for the rationale).
      formats: ["es"],
    },
    emptyOutDir: mode !== "development",
    sourcemap: true,
  },
  plugins: [
    rejectRuntimeEnhancerImports(),
    externals({
      peerDeps: true,
      deps: true,
      devDeps: true,
    }),
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
  ],
}))
