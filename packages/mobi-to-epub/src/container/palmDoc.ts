import { MobiError } from "../MobiError.ts"

/**
 * PalmDOC compression: LZ77 with literal runs and a space prefix.
 * At most 10 bytes come out of 2 bytes in.
 *
 * @see https://wiki.mobileread.com/wiki/PalmDOC
 */
export const decompressPalmDoc = (input: Uint8Array) => {
  const output = new Uint8Array(input.length * 5)
  let outputLength = 0
  let index = 0

  while (index < input.length) {
    const byte = input[index++] ?? 0

    if (byte >= 0x01 && byte <= 0x08) {
      output.set(input.subarray(index, index + byte), outputLength)
      outputLength += Math.min(byte, input.length - index)
      index += byte
    } else if (byte <= 0x7f) {
      output[outputLength++] = byte
    } else if (byte <= 0xbf) {
      const pair = (byte << 8) | (input[index++] ?? 0)
      const distance = (pair & 0x3fff) >>> 3
      const length = (pair & 0b111) + 3

      if (distance === 0 || distance > outputLength) {
        throw new MobiError("corrupt", "A PalmDOC copy reaches before the text")
      }

      for (let copied = 0; copied < length; copied++) {
        output[outputLength] = output[outputLength - distance] ?? 0
        outputLength++
      }
    } else {
      output[outputLength++] = 0x20
      output[outputLength++] = byte ^ 0x80
    }
  }

  return output.subarray(0, outputLength)
}
