const PREFIXED_PROPERTY =
  /(^|[;{(\s/])-(?:epub-([a-z-]+)|webkit-(writing-mode))(\s*:\s*)([^;{}!]*)/g

/** The properties that CSS has under another name than their prefixed one. */
const STANDARD_PROPERTIES = new Map([
  [`text-combine`, `text-combine-upright`],
  [`text-combine-horizontal`, `text-combine-upright`],
])

/** The keywords of prefixed properties that CSS has under another name. */
const STANDARD_KEYWORDS = new Map([
  [`text-combine: horizontal`, `all`],
  [`text-orientation: rotate-normal`, `sideways`],
  [`text-orientation: rotate-right`, `sideways`],
  [`text-orientation: sideways-right`, `sideways`],
  [`text-orientation: vertical-right`, `mixed`],
  [`text-underline-position: alphabetic`, `auto`],
])

/**
 * Gives the prefixed properties of EPUB their standard names, since browsers
 * know few of them. `-webkit-writing-mode`, which Firefox does not know, gets
 * its standard name too.
 *
 * @see https://www.w3.org/TR/epub-33/#sec-css-prefixed
 */
export const toStandardCss = (css: string) =>
  css
    .replace(
      PREFIXED_PROPERTY,
      (
        _,
        characterBefore: string,
        epubProperty: string | undefined,
        webkitProperty: string,
        colon: string,
        value: string,
      ) => {
        const property = epubProperty ?? webkitProperty
        const keyword = value.trim()
        const standardKeyword = STANDARD_KEYWORDS.get(`${property}: ${keyword}`)
        const standardValue =
          standardKeyword === undefined
            ? value
            : value.replace(keyword, standardKeyword)

        return `${characterBefore}${STANDARD_PROPERTIES.get(property) ?? property}${colon}${standardValue}`
      },
    )
    .replace(/([\s:])-epub-fullwidth(?![\w-])/g, `$1full-width`)
