import { detectMimeTypeFromName } from "@prose-reader/shared"
import type { Extractor } from "node-unrar-js"
import { createArchiveFromEntries } from "./createArchiveFromEntries.ts"
import { uint8ArrayFileAccessors } from "./fileAccessors.ts"
import type { Archive } from "./types.ts"

/**
 * `node-unrar-js`'s `extract({ files })` returns a generator that keeps WASM
 * resources alive until it is consumed end-to-end; spreading into an array is
 * the documented way to drain and free it.
 */
const extractEntryBytes = (
  extractor: Extractor<Uint8Array>,
  uri: string,
): Uint8Array => {
  const extracted = extractor.extract({ files: [uri] })
  const files = [...extracted.files]
  const bytes = files[0]?.extraction

  if (!bytes) {
    throw new Error(
      `node-unrar-js failed to extract entry "${uri}" from the RAR archive`,
    )
  }

  return bytes
}

export const createArchiveFromNodeUnrarJs = async (
  extractor: Extractor<Uint8Array>,
  options: {
    name?: string
    encodingFormat?: string
  } = {},
): Promise<Archive> =>
  createArchiveFromEntries(
    [...extractor.getFileList().fileHeaders],
    (header) =>
      header.flags.directory
        ? { dir: true, uri: header.name }
        : {
            dir: false,
            uri: header.name,
            size: header.unpSize,
            ...uint8ArrayFileAccessors(
              async () => extractEntryBytes(extractor, header.name),
              detectMimeTypeFromName(header.name) ?? ``,
            ),
          },
    { ...options, close: () => Promise.resolve() },
  )
