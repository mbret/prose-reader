import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))

export const publishedPackages = readdirSync(join(ROOT, "packages"))
  .map((directoryName) => `packages/${directoryName}/package.json`)
  .filter((manifestPath) => existsSync(join(ROOT, manifestPath)))
  .map((manifestPath) => ({
    directory: dirname(join(ROOT, manifestPath)),
    manifestPath,
    manifest: JSON.parse(readFileSync(join(ROOT, manifestPath), "utf8")),
  }))
  .filter(({ manifest }) => !manifest.private)
