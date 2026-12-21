/**
 * A MOBI book seen as the files of an EPUB. Each file is converted when it is
 * read, from the records it needs.
 */
export type MobiEpub = {
  /**
   * The path of each file, in the order an EPUB zip holds them: `mimetype`
   * first, then `META-INF/container.xml`, the package document, and the rest.
   */
  paths: readonly string[]
  /** Converts the file at `path`. Rejects when the EPUB has no such file. */
  getFile: (path: string) => Promise<Uint8Array>
  /**
   * Converts the files one at a time, in the order of {@link MobiEpub.paths},
   * for writing a zip without holding the whole book in memory.
   */
  entries: () => AsyncGenerator<MobiEpubEntry>
}

export type MobiEpubEntry = { path: string; data: Uint8Array }

/** A file of the EPUB and how to convert it. */
type ConvertibleFile = { path: string; convert: () => Promise<Uint8Array> }

export const createMobiEpub = (files: readonly ConvertibleFile[]): MobiEpub => {
  const convertByPath = new Map(
    files.map(({ path, convert }) => [path, convert]),
  )
  const getFile = async (path: string) => {
    const convert = convertByPath.get(path)

    if (!convert) throw new Error(`The EPUB has no file at ${path}`)

    return convert()
  }

  return {
    paths: files.map(({ path }) => path),
    getFile,
    entries: async function* () {
      for (const { path } of files) yield { path, data: await getFile(path) }
    },
  }
}
