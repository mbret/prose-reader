import { MobiError } from "../MobiError.ts"
import { type IndexTable, readIndexTable } from "./indexTable.ts"
import { NO_RECORD } from "./mobiHeader.ts"
import type { MobiEdition } from "./openMobiContainer.ts"

/**
 * A position in a KF8 book: a fragment, counted from 0, and an offset from
 * where that fragment goes, as in a `kindle:pos:fid:…:off:…` link.
 */
export type Kf8Position = { fragmentIndex: number; offset: number }

/** An entry of the table of contents of a MOBI book. */
export type NcxEntry = {
  label: string
  /**
   * Byte offset of the target in the decompressed text: a `filepos`. In KF8,
   * the position in the text with each document put together.
   */
  offset: number
  /** In KF8, the target as a fragment and an offset. */
  kf8Position: Kf8Position | undefined
  children: NcxEntry[]
}

const TAG_OFFSET = 1
const TAG_LABEL = 3
const TAG_KF8_POSITION = 6
const TAG_PARENT = 21

const readKf8Position = (
  values: readonly number[] | undefined,
): Kf8Position | undefined => {
  const [fragmentIndex, offset] = values ?? []

  return fragmentIndex === undefined || offset === undefined
    ? undefined
    : { fragmentIndex, offset }
}

/** Turns the entries of the NCX index into a tree. */
const readNcx = ({ entries, strings }: IndexTable): NcxEntry[] => {
  const ncxEntries = entries.map(
    (entry): NcxEntry => ({
      label: strings.get(entry.tags.get(TAG_LABEL)?.[0] ?? -1) ?? "",
      offset: entry.tags.get(TAG_OFFSET)?.[0] ?? 0,
      kf8Position: readKf8Position(entry.tags.get(TAG_KF8_POSITION)),
      children: [],
    }),
  )
  const roots: NcxEntry[] = []

  entries.forEach((entry, index) => {
    const ncxEntry = ncxEntries[index]
    const parentIndex = entry.tags.get(TAG_PARENT)?.[0]
    const parent =
      parentIndex !== undefined && parentIndex < index
        ? ncxEntries[parentIndex]
        : undefined

    if (!ncxEntry) return

    if (parent) parent.children.push(ncxEntry)
    else roots.push(ncxEntry)
  })

  return roots
}

/**
 * The table of contents of an edition. Empty when the edition has none, or
 * when its index is not valid: a broken table of contents leaves the book
 * readable.
 */
export const readEditionNcx = async (
  edition: Pick<MobiEdition, "header" | "recordCount" | "readRecord">,
): Promise<NcxEntry[]> => {
  if (edition.header.ncxIndexRecord === NO_RECORD) return []

  try {
    return readNcx(await readIndexTable(edition, edition.header.ncxIndexRecord))
  } catch (error) {
    if (error instanceof MobiError && error.reason === "corrupt") return []

    throw error
  }
}
