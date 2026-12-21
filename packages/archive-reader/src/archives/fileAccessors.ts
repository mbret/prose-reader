import type { FileRecord } from "./types.ts"

type FileContentAccessors = Pick<FileRecord, "blob" | "arrayBuffer">

/**
 * Derives the content accessors of a {@link FileRecord} from a single `Blob`
 * source. Content is not retained between calls so a long-lived archive does
 * not pin decompressed bytes in memory.
 */
export const blobFileAccessors = (
  blob: () => Promise<Blob>,
): FileContentAccessors => ({
  blob,
  arrayBuffer: () => blob().then((value) => value.arrayBuffer()),
})

/**
 * Derives the content accessors of a {@link FileRecord} from an `ArrayBuffer`
 * source, avoiding a `Blob` round-trip for binary-native archives. Content is
 * not retained between calls.
 */
export const arrayBufferFileAccessors = (
  arrayBuffer: () => Promise<ArrayBuffer>,
  type = ``,
): FileContentAccessors => ({
  arrayBuffer,
  blob: () => arrayBuffer().then((value) => new Blob([value], { type })),
})

/**
 * Derives the content accessors of a {@link FileRecord} from a `Uint8Array`
 * source. The bytes are copied only when they are a view into a larger
 * buffer, such as a pooled Node `Buffer` or a range of a whole file.
 */
export const uint8ArrayFileAccessors = (
  uint8Array: () => Promise<Uint8Array>,
  type = ``,
): FileContentAccessors =>
  arrayBufferFileAccessors(async () => {
    const bytes = await uint8Array()
    const { buffer } = bytes

    return buffer instanceof ArrayBuffer &&
      bytes.byteOffset === 0 &&
      bytes.byteLength === buffer.byteLength
      ? buffer
      : // Not `bytes.slice()`: on a Node `Buffer`, it is a view, not a copy.
        new Uint8Array(bytes).buffer
  }, type)
