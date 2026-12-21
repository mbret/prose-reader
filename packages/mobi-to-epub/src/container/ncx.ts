import { MobiError } from "../MobiError.ts"
import { type IndexTable, readIndexTable } from "./indexTable.ts"
import { NO_RECORD } from "./mobiHeader.ts"
import type { MobiEdition } from "./openMobiContainer.ts"

/** An entry of the table of contents of a MOBI book. */
export type NcxEntry = {
  label: string
  /** Byte offset of the target in the decompressed text: a `filepos`. */
  offset: number
  children: NcxEntry[]
}

const TAG_OFFSET = 1
const TAG_LABEL = 3
const TAG_PARENT = 21

/** Turns the entries of the NCX index into a tree. */
const readNcx = ({ entries, strings }: IndexTable): NcxEntry[] => {
  const ncxEntries = entries.map(
    (entry): NcxEntry => ({
      label: strings.get(entry.tags.get(TAG_LABEL)?.[0] ?? -1) ?? "",
      offset: entry.tags.get(TAG_OFFSET)?.[0] ?? 0,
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
