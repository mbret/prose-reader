import { MobiError } from "../MobiError.ts"

/**
 * Decodes bytes one character per byte, whatever their encoding: for magic
 * numbers, and for markup whose string positions must stay byte offsets.
 */
export const bytesToBinaryString = (bytes: Uint8Array) => {
  const chunks: string[] = []
  const chunkLength = 0x2000

  for (let start = 0; start < bytes.length; start += chunkLength) {
    chunks.push(
      String.fromCharCode(...bytes.subarray(start, start + chunkLength)),
    )
  }

  return chunks.join("")
}

export const binaryStringToBytes = (binary: string) => {
  const bytes = new Uint8Array(binary.length)

  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index)
  }

  return bytes
}

export const concatBytes = (chunks: readonly Uint8Array[]) => {
  const output = new Uint8Array(
    chunks.reduce((total, chunk) => total + chunk.length, 0),
  )
  let offset = 0

  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.length
  }

  return output
}

/**
 * Reads the numbers and byte ranges of a record. The offsets come from the
 * file, so a read outside the record throws a `corrupt` {@link MobiError}
 * rather than a `RangeError` or a silent zero.
 */
export const createCheckedByteView = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const assertInside = (start: number, end: number) => {
    if (!(start >= 0 && start <= end && end <= bytes.length)) {
      throw new MobiError(
        "corrupt",
        `A read from ${start} to ${end} is outside a record of ${bytes.length} bytes`,
      )
    }
  }

  return {
    length: bytes.length,
    uint8: (offset: number) => {
      assertInside(offset, offset + 1)

      return view.getUint8(offset)
    },
    uint16: (offset: number) => {
      assertInside(offset, offset + 2)

      return view.getUint16(offset)
    },
    uint32: (offset: number) => {
      assertInside(offset, offset + 4)

      return view.getUint32(offset)
    },
    bytes: (start: number, end: number) => {
      assertInside(start, end)

      return bytes.subarray(start, end)
    },
  }
}

export type CheckedByteView = ReturnType<typeof createCheckedByteView>

/** The text encoding of a code page number of a MOBI header or an index. */
export const textEncodingOfCodePage = (codePage: number) =>
  codePage === 65001 ? "utf-8" : "windows-1252"
