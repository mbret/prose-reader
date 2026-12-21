/**
 * A MOBI book seen as the files of an EPUB. Each file is converted when it is
 * read, from the records it needs.
 */
export type MobiEpub = {
  /**
   * The files, in the order an EPUB zip holds them: `mimetype` first, then
   * `META-INF/container.xml`, the package document, and the rest.
   */
  files: readonly MobiEpubFile[]
  /** Converts the file at `path`. Rejects when the EPUB has no such file. */
  getFile: (path: string) => Promise<Uint8Array>
  /**
   * Converts the files one at a time, in the order of {@link MobiEpub.files},
   * for writing a zip without holding the whole book in memory.
   */
  entries: () => AsyncGenerator<MobiEpubEntry>
}

/** A file of the EPUB, known before it is converted. */
export type MobiEpubFile = {
  path: string
  /**
   * For a document of the reading order, an estimate of its length in
   * bytes, known without converting it: the length of its text in the book.
   * It weighs the documents against each other, such as for a reading
   * progress. The exact length is known only once the document is converted.
   */
  estimatedSize?: number
}

export type MobiEpubEntry = { path: string; data: Uint8Array }

/** A file of the EPUB and how to convert it. */
type ConvertibleFile = MobiEpubFile & { convert: () => Promise<Uint8Array> }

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
    files: files.map(({ convert: _convert, ...file }) => file),
    getFile,
    entries: async function* () {
      for (const { path } of files) yield { path, data: await getFile(path) }
    },
  }
}
