import { binaryStringToBytes } from "../container/bytes.ts"
import type { NavEntry } from "../epub/epubFiles.ts"
import { findTags, readAttributes } from "../markup.ts"
import { readMobi7References } from "./markup.ts"

const BASIC_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
}

const toCharacter = (codePoint: number, entity: string) =>
  codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity

/**
 * Decodes character references and the entities of XML and `&nbsp;`. Another
 * named entity stays as it is written.
 */
const decodeBasicEntities = (text: string) =>
  text.replace(
    /&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi,
    (entity, decimal, hexadecimal, name: string | undefined) => {
      if (decimal) return toCharacter(Number(decimal), entity)
      if (hexadecimal)
        return toCharacter(Number.parseInt(hexadecimal, 16), entity)

      return BASIC_ENTITIES[name?.toLowerCase() ?? ""] ?? entity
    },
  )

/**
 * The links of an HTML table of contents, the page that the guide of a book
 * without an NCX names: each `<a filepos>` and the text it holds.
 */
export const readGuideTocEntries = ({
  source,
  textDecoder,
  hrefOfFilepos,
}: {
  /** The page from the guide's target, as a binary string. */
  source: string
  textDecoder: TextDecoder
  hrefOfFilepos: (filepos: number) => string
}) => {
  const entries: NavEntry[] = []
  let link: { href: string; labelStart: number } | undefined

  for (const tag of findTags(source)) {
    if (tag.name !== "a") continue

    if (!tag.isEndTag) {
      const { filepos } = readMobi7References(readAttributes(tag))

      link =
        filepos === undefined
          ? undefined
          : { href: hrefOfFilepos(filepos), labelStart: tag.end }
    } else if (link) {
      const labelSource = source
        .slice(link.labelStart, tag.start)
        .replace(/<[^>]*>/g, "")
      const label = decodeBasicEntities(
        textDecoder.decode(binaryStringToBytes(labelSource)),
      )
        .replace(/\s+/g, " ")
        .trim()

      if (label) entries.push({ label, href: link.href, children: [] })
      link = undefined
    }
  }

  return entries
}
