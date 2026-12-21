import { readFileSync } from "node:fs"
import type { RandomAccessReader } from "../RandomAccessReader.ts"

export type FixtureName =
  | "synthetic.mobi"
  | "synthetic-uncompressed.mobi"
  | "synthetic-combo.mobi"
  | "synthetic.azw3"
  | "styles.azw3"

export const readFixture = (name: FixtureName) =>
  new Uint8Array(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)))

export const bytesReader = (bytes: Uint8Array): RandomAccessReader => ({
  size: bytes.length,
  read: async (offset, length) => bytes.slice(offset, offset + length),
})

/** A reader that records each range it reads. */
export const createRecordingReader = (bytes: Uint8Array) => {
  const reads: { offset: number; length: number }[] = []

  return {
    reads,
    reader: {
      size: bytes.length,
      read: async (offset: number, length: number) => {
        reads.push({ offset, length })

        return bytes.slice(offset, offset + length)
      },
    } satisfies RandomAccessReader,
  }
}

/** The offset of a record in a Palm database. */
export const recordOffset = (bytes: Uint8Array, record: number) =>
  new DataView(bytes.buffer, bytes.byteOffset).getUint32(78 + record * 8)

/** A copy of a fixture with one field of a record changed. */
export const withRecordField = (
  bytes: Uint8Array,
  {
    record,
    fieldOffset,
    value,
    size,
  }: { record: number; fieldOffset: number; value: number; size: 16 | 32 },
) => {
  const copy = bytes.slice()
  const view = new DataView(copy.buffer)
  const offset = recordOffset(copy, record) + fieldOffset

  if (size === 16) view.setUint16(offset, value)
  else view.setUint32(offset, value)

  return copy
}

/** A copy of a fixture with one 16 bits field of record 0 changed. */
export const withRecord0Uint16 = (
  bytes: Uint8Array,
  fieldOffset: number,
  value: number,
) => withRecordField(bytes, { record: 0, fieldOffset, value, size: 16 })
