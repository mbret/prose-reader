import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

interface PackageManifest {
  exports: Record<string, string | { types: string; default: string }>
}

interface PackageEntry {
  /** Path of the bundle under `dist/`, without its extension: `web/index`. */
  bundleName: string
  /** Path of the source file from the package directory: `src/web/index.ts`. */
  sourceFile: string
}

/**
 * The entries of a package, read from the `exports` of its package.json.
 * `default` gives the bundle to write. `types` gives the source, because `tsc`
 * writes the declarations of `src/` to `dist/` under the same paths. A target
 * with no types, such as a stylesheet, is not an entry.
 */
export const readPackageEntries = (packageDir: string): PackageEntry[] => {
  const manifest: PackageManifest = JSON.parse(
    readFileSync(resolve(packageDir, "package.json"), "utf8"),
  )

  return Object.values(manifest.exports).flatMap((target) =>
    typeof target === "string"
      ? []
      : [
          {
            bundleName: target.default.replace(/^\.\/dist\/(.+)\.js$/, "$1"),
            sourceFile: target.types.replace(
              /^\.\/dist\/(.+)\.d\.ts$/,
              "src/$1.ts",
            ),
          },
        ],
  )
}

/**
 * The TypeScript configs that write a package's declarations. A package whose
 * entries run on different platforms has one for each: `tsconfig.build.*.json`.
 */
export const listDeclarationConfigs = (packageDir: string) =>
  readdirSync(packageDir).filter((fileName) =>
    /^tsconfig\.build(\..+)?\.json$/.test(fileName),
  )
