import {
  type Archive,
  type ArchiveOpfParsed,
  getArchiveFileRecordByUri,
  readArchiveOpf,
  readObfuscatedFont,
  resolveManifestFallbacks,
  toContainerUri,
} from "@prose-reader/archive-reader"
import type { StreamerResourceHookFactory } from "../../hooks.ts"
import { Report } from "../../report.ts"
import { calibreFixHook } from "./hooks/calibreFixHook.ts"
import {
  documentStylesFixHook,
  styleSheetFixHook,
} from "./hooks/cssFixHooks.ts"
import { defaultHook } from "./hooks/defaultHook.ts"
import { selfClosingTagsFixHook } from "./hooks/selfClosingTagsFixHook.ts"
import type { HookResource } from "./hooks/types.ts"

/**
 * The file to serve for the one a document asks for: its fallback in the
 * manifest when some browsers cannot show it, else itself.
 */
const getPathOfFileToServe = (
  requestedPath: string,
  archiveOpf: ArchiveOpfParsed | undefined,
) => {
  const fallback =
    archiveOpf && resolveManifestFallbacks(archiveOpf).get(requestedPath)

  return fallback
    ? toContainerUri(fallback.href, archiveOpf.basePath)
    : requestedPath
}

/**
 * Builds one streamed asset from `archive` (hot path: typically once per
 * fetched file in the reader).
 *
 * **OPF limitation:** Unlike manifest generation, this API does not take
 * `ArchiveOpfParsed`. It reads and parses the package document for each
 * resource, for the fallbacks and the media types of the manifest. Usually
 * fine (small OPF); if profiling shows regressions, address
 * explicitly—e.g. optional `archiveOpf` (or equivalent) threaded from
 * `Streamer.fetchResource` / manifest, or an opt-in cache on `Archive` wired at
 * construction time—rather than hidden process-wide memoization.
 */
export const generateResourceFromArchive = async (
  archive: Archive,
  requestedPath: string,
  { hooks = [] }: { hooks?: StreamerResourceHookFactory[] } = {},
) => {
  const defaultResource: HookResource = {
    params: {},
  }

  try {
    // the manifest of a book lists its files when its package document is
    // malformed, so they have to be served too
    const archiveOpf = await readArchiveOpf(archive).catch(() => undefined)
    const resourcePath = getPathOfFileToServe(requestedPath, archiveOpf)
    const resourceHooks = [
      ...hooks.map((hook) => hook({ archive, resourcePath })),
      defaultHook({ archive, archiveOpf, resourcePath }),
      selfClosingTagsFixHook({ archive, resourcePath }),
      styleSheetFixHook({ archive, resourcePath }),
      documentStylesFixHook({ archive, resourcePath }),
      calibreFixHook({ archive, resourcePath }),
    ]
    const resource = await resourceHooks.reduce(async (manifest, gen) => {
      return await gen(await manifest)
    }, Promise.resolve(defaultResource))

    Report.log("Generated resource", resourcePath, resource)

    if (resource.body !== undefined) {
      return resource
    }

    const file = getArchiveFileRecordByUri(archive, resourcePath)

    if (!file) {
      throw new Error(`no file found for resourcePath:${resourcePath}`)
    }

    const restoredFont =
      archiveOpf &&
      (await readObfuscatedFont(archive, resourcePath, { opf: archiveOpf }))

    return {
      ...resource,
      body: restoredFont ?? (await file.blob()),
    }
  } catch (e) {
    Report.error(e)

    throw e
  }
}
