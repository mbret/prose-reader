/**
 * A text record can end with entries that are not text, such as indexing
 * data. Bit 0 of the MOBI header's extra data flags marks the bytes of a
 * multibyte character cut by the end of the record. Each other set bit is one
 * entry, which ends with its own size.
 */
export const removeTrailingEntries = (
  record: Uint8Array,
  extraDataFlags: number,
) => {
  let text = record

  for (let flags = extraDataFlags >>> 1; flags > 0; flags >>>= 1) {
    if ((flags & 1) === 0) continue

    // The size is a backward variable-width integer: 7 bits per byte, the
    // first byte of the integer has its high bit set.
    let size = 0

    for (const byte of text.subarray(-4)) {
      if (byte & 0x80) size = 0
      size = (size << 7) | (byte & 0x7f)
    }

    text = text.subarray(0, Math.max(0, text.length - size))
  }

  if (extraDataFlags & 1) {
    const multibyteLength = ((text[text.length - 1] ?? 0) & 0b11) + 1
    text = text.subarray(0, Math.max(0, text.length - multibyteLength))
  }

  return text
}
