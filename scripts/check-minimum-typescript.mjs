/**
 * Checks that the published declarations compile with the oldest TypeScript
 * that the install guide supports
 * (`apps/docs/src/content/docs/get-started/getting-started.md`). A newer
 * TypeScript emits them, and can write a type that the oldest one does not
 * have, such as `MapIterator`, from TypeScript 5.6. Run it after the build.
 *
 * An error in the declarations of a dependency is left out: `pdfjs-dist`, for
 * one, needs a newer TypeScript than prose does.
 */
import { join } from "node:path"
import ts from "typescript-5.0"
import { publishedPackages } from "./published-packages.mjs"

const MINIMUM_VERSION = "5.0"

// `pnpm update --latest` raises the version behind the `typescript-5.0` alias.
// This runs before the first use of the compiler API, which TypeScript 7 lacks.
if (ts.versionMajorMinor !== MINIMUM_VERSION) {
  console.error(
    `The typescript-5.0 dev dependency is TypeScript ${ts.version}. Set it back to ${MINIMUM_VERSION}.`,
  )
  process.exit(1)
}

const BUNDLER = {
  name: "bundler",
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
}
const NODE_NEXT = {
  name: "nodenext",
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
}

/**
 * These entries expose types of Chakra UI and of react-native-webview, which
 * no version of TypeScript resolves under `nodenext`.
 */
const BUNDLER_ONLY_ENTRIES = [
  "@prose-reader/react-reader",
  "@prose-reader/react-native",
]

const publishedEntries = publishedPackages.flatMap(({ directory, manifest }) =>
  Object.entries(manifest.exports)
    .filter(([, target]) => target.types)
    .map(([subpath, target]) => ({
      specifier: join(manifest.name, subpath),
      declaration: join(directory, target.types),
      packageDirectory: directory,
    })),
)

/**
 * Each entry gets a program of its own, as in an app that imports nothing
 * else. In a shared program, a global type that one entry's dependencies
 * declare would hide that another entry lacks it: `@types/node` declares
 * `Float16Array`.
 */
const getEntryErrors = (
  { declaration, packageDirectory },
  { module, moduleResolution },
) => {
  const options = {
    module,
    moduleResolution,
    target: ts.ScriptTarget.ESNext,
    strict: true,
    noEmit: true,
    types: [],
  }
  const host = ts.createCompilerHost(options)
  const program = ts.createProgram([declaration], options, host)
  const declarationErrors = program
    .getSourceFiles()
    .filter(({ fileName }) => fileName.startsWith(`${packageDirectory}/`))
    .flatMap((file) => [
      ...program.getSyntacticDiagnostics(file),
      ...program.getSemanticDiagnostics(file),
    ])

  // The options diagnostics report a declaration file that is not built.
  return ts.formatDiagnostics(
    [...program.getOptionsDiagnostics(), ...declarationErrors],
    host,
  )
}

const failures = publishedEntries.flatMap((entry) => {
  const resolutions = BUNDLER_ONLY_ENTRIES.includes(entry.specifier)
    ? [BUNDLER]
    : [BUNDLER, NODE_NEXT]

  return resolutions.flatMap((resolution) => {
    const errors = getEntryErrors(entry, resolution)
    return errors
      ? [`${entry.specifier}, with ${resolution.name} resolution:\n${errors}`]
      : []
  })
})

if (failures.length > 0) {
  console.error(
    `TypeScript ${ts.version} fails on the published declarations:\n\n${failures.join("\n")}`,
  )
  process.exit(1)
}

console.log(
  `TypeScript ${ts.version} reads the types of all ${publishedEntries.length} published entries.`,
)
