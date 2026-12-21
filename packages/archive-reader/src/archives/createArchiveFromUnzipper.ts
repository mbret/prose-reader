import { detectMimeTypeFromName } from "@prose-reader/shared"
import type { CentralDirectory } from "unzipper"
import { createArchiveFromEntries } from "./createArchiveFromEntries.ts"
import { uint8ArrayFileAccessors } from "./fileAccessors.ts"
import type { Archive } from "./types.ts"

export const createArchiveFromUnzipper = async (
  directory: CentralDirectory,
  options: {
    name?: string
    encodingFormat?: string
  } = {},
): Promise<Archive> =>
  createArchiveFromEntries(
    directory.files,
    (file) =>
      file.type === `Directory`
        ? { dir: true, uri: file.path }
        : {
            dir: false,
            uri: file.path,
            size: file.uncompressedSize,
            ...uint8ArrayFileAccessors(
              () => file.buffer(),
              detectMimeTypeFromName(file.path) ?? ``,
            ),
          },
    { ...options, close: () => Promise.resolve() },
  )
