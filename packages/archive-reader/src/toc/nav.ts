import { getUriBasePath } from "@prose-reader/shared"
import {
  XmlCDataNode,
  XmlDocument,
  type XmlElement,
  type XmlNodeBase,
  XmlTextNode,
} from "xmldoc"
import { readRecordAsText } from "../archives/readRecordAsText.ts"
import { type Archive, getArchiveFileRecordByUri } from "../archives/types.ts"
import type { OpfMetadata } from "../metadata/opf/parse.ts"
import { toContainerHref, toContainerUri } from "../utils/toContainerUri.ts"
import { tokenizeXmlSpaceSeparatedList } from "../utils/tokenizeXmlSpaceSeparatedList.ts"
import {
  childNamedLocal,
  childrenNamedLocal,
  isXmlElement,
  localNameEq,
} from "../utils/xmlLocalNames.ts"
import type { ArchiveTocItem } from "./types.ts"

const manifestItemIsNavDocument = (item: {
  readonly properties?: string
}): boolean => tokenizeXmlSpaceSeparatedList(item.properties).includes(`nav`)

const isTocNav = (nav: XmlElement): boolean =>
  tokenizeXmlSpaceSeparatedList(nav.attr[`epub:type`]).includes(`toc`)

const getDescendantNavs = (element: XmlElement): XmlElement[] =>
  element.children
    .filter(isXmlElement)
    .flatMap((child) =>
      localNameEq(child.name, `nav`) ? [child] : getDescendantNavs(child),
    )

/**
 * The text of a node and of what is inside it, with the text alternative of
 * each element that has no text, such as an image.
 */
const getTextOrAlternative = (node: XmlNodeBase): string => {
  if (node instanceof XmlTextNode) return node.text
  if (node instanceof XmlCDataNode) return node.cdata
  if (!isXmlElement(node)) return ``
  if (localNameEq(node.name, `br`)) return ` `

  const text = node.children.map(getTextOrAlternative).join(``)

  return text.trim() ? text : (node.attr.alt ?? node.attr.title ?? text)
}

/**
 * The label of an `a` or a `span`. The title of the element itself is the
 * alternative of a whole label with no text, so what is inside comes first.
 */
const getLabel = (element: XmlElement): string =>
  getTextOrAlternative(element).replace(/\s+/g, ` `).trim()

/**
 * @see https://www.w3.org/TR/epub-33/#sec-nav-def-model
 */
const mapNavListItem = (
  listItem: XmlElement,
  { basePath }: { basePath: string },
): ArchiveTocItem => {
  const labelElement =
    childNamedLocal(listItem, `a`) ?? childNamedLocal(listItem, `span`)
  const link =
    labelElement && localNameEq(labelElement.name, `span`)
      ? childNamedLocal(labelElement, `a`)
      : labelElement
  const path = link?.attr.href ? toContainerHref(link.attr.href, basePath) : ``

  return {
    title: labelElement ? getLabel(labelElement) : ``,
    path,
    containerHref: path,
    contents: mapNavList(listItem, { basePath }),
  }
}

/** The entries of the list that a `nav`, or an entry of its list, holds. */
const mapNavList = (
  parent: XmlElement,
  { basePath }: { basePath: string },
): ArchiveTocItem[] => {
  const list = childNamedLocal(parent, `ol`)

  return list
    ? childrenNamedLocal(list, `li`).map((listItem) =>
        mapNavListItem(listItem, { basePath }),
      )
    : []
}

const buildTocFromNavDocument = (
  navDocument: XmlDocument,
  { basePath }: { basePath: string },
): ArchiveTocItem[] => {
  const navs = getDescendantNavs(navDocument)
  const tocNav = navs.find(isTocNav) ?? navs[0]

  return tocNav ? mapNavList(tocNav, { basePath }) : []
}

export const resolveTocFromNav = async ({
  opf,
  opfBasePath,
  archive,
}: {
  opf: OpfMetadata
  opfBasePath: string
  archive: Archive
}): Promise<ArchiveTocItem[] | undefined> => {
  const navItem = opf.manifestItems.find(manifestItemIsNavDocument)

  if (navItem?.href) {
    const navRecord = getArchiveFileRecordByUri(
      archive,
      toContainerUri(navItem.href, opfBasePath),
    )

    if (navRecord) {
      const doc = new XmlDocument(await readRecordAsText(navRecord))

      /**
       * links inside toc.xhtml are relative to the toc.xhtml file,
       * not the opf file anymore
       */
      return buildTocFromNavDocument(doc, {
        basePath: getUriBasePath(navRecord.uri),
      })
    }
  }

  return undefined
}
