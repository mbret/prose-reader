/**
 * Reads a range of a file, so the book is never loaded whole. Any source that
 * can read a range works, such as a Node file handle or HTTP range requests.
 */
export type RandomAccessReader = {
  /** The size of the file, in bytes. */
  size: number
  /**
   * Resolves with the `length` bytes that start at `offset`, or fewer when the
   * file ends before `offset + length`. Several reads can run at once, such as
   * one for each image of the book when it opens.
   */
  read: (offset: number, length: number) => Promise<Uint8Array>
}

export const toRandomAccessReader = (
  source: Blob | RandomAccessReader,
): RandomAccessReader => {
  if (!(source instanceof Blob)) return source

  return {
    size: source.size,
    read: async (offset, length) =>
      new Uint8Array(await source.slice(offset, offset + length).arrayBuffer()),
  }
}
