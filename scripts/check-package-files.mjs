/**
 * Checks two things about each published package:
 *
 * - Every file its manifest names exists: `main`, `types`, and each target of
 *   `exports`. Run it after the build, before `@arethetypeswrong/cli`, which
 *   passes a package that has no declarations at all, as if it were a package
 *   without types. The declarations are a build step of their own, so a build
 *   that skips it would otherwise ship untyped.
 * - Its declaration configs list the entries of `exports`. The Vite build reads
 *   its entries from `exports`, but a TypeScript config has to repeat them.
 */
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import {
  listDeclarationConfigs,
  readPackageEntries,
} from "../config/packageBuild.mts"

const PACKAGES = fileURLToPath(new URL("../packages", import.meta.url))

const targetsOf = (exportsField) =>
  typeof exportsField === "string"
    ? [exportsField]
    : Object.values(exportsField ?? {}).flatMap(targetsOf)

const publishedPackages = readdirSync(PACKAGES).flatMap((name) => {
  const packageDir = join(PACKAGES, name)
  const manifestPath = join(packageDir, "package.json")
  if (!existsSync(manifestPath)) return []
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"))
  return manifest.private ? [] : [{ packageDir, manifest }]
})

const missingFiles = publishedPackages.flatMap(({ packageDir, manifest }) => {
  const targets = [
    manifest.main,
    manifest.types,
    ...targetsOf(manifest.exports),
  ]
  return [...new Set(targets.filter(Boolean))]
    .filter((target) => !existsSync(join(packageDir, target)))
    .map((target) => `  ${manifest.name}: ${target}`)
})

/** The `files` of a config, with those it takes from the configs it extends. */
const sourceFilesOfConfig = (packageDir, config) =>
  JSON.parse(
    execFileSync("tsc", ["--showConfig", "-p", config], {
      cwd: packageDir,
      encoding: "utf8",
    }),
  )
    .files.map((file) => file.replace(/^\.\//, ""))
    .filter((file) => !file.endsWith(".d.ts"))

const entryMismatches = publishedPackages.flatMap(
  ({ packageDir, manifest }) => {
    const exported = new Set(
      readPackageEntries(packageDir).map(({ sourceFile }) => sourceFile),
    )
    const declared = new Set(
      listDeclarationConfigs(packageDir).flatMap((config) =>
        sourceFilesOfConfig(packageDir, config),
      ),
    )
    return [...exported.symmetricDifference(declared)].map(
      (file) => `  ${manifest.name}: ${file}`,
    )
  },
)

if (missingFiles.length > 0) {
  console.error(
    `Files named in package manifests are missing:\n${missingFiles.join("\n")}`,
  )
}

if (entryMismatches.length > 0) {
  console.error(
    `Entries that only one of "exports" and the "files" of tsconfig.build*.json names:\n${entryMismatches.join("\n")}`,
  )
}

if (missingFiles.length > 0 || entryMismatches.length > 0) {
  process.exit(1)
}
