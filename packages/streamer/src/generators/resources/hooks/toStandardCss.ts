/** A string, a comment, or a name with the value that starts after its colon. */
const CSS_TOKEN =
  /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?\*\/|([.#]?[\w-]+)(?:(\s*:\s*)([\w-]*))?/g

const PREFIXED_PROPERTY = /^-(?:epub-(.+)|webkit-(writing-mode))$/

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

const PREFIXED_FULL_WIDTH = `-epub-fullwidth`
const STANDARD_FULL_WIDTH = `full-width`

const toStandardToken = (
  token: string,
  name: string | undefined,
  colon: string | undefined,
  keyword: string,
) => {
  if (name === undefined) return token

  if (colon === undefined) {
    return name === PREFIXED_FULL_WIDTH ? STANDARD_FULL_WIDTH : token
  }

  if (keyword === PREFIXED_FULL_WIDTH) {
    return `${name}${colon}${STANDARD_FULL_WIDTH}`
  }

  const [, epubProperty, webkitProperty] = PREFIXED_PROPERTY.exec(name) ?? []
  const property = epubProperty ?? webkitProperty

  if (property === undefined) return token

  const standardProperty = STANDARD_PROPERTIES.get(property) ?? property
  const standardKeyword =
    STANDARD_KEYWORDS.get(`${property}: ${keyword}`) ?? keyword

  return `${standardProperty}${colon}${standardKeyword}`
}

/**
 * Gives the prefixed properties of EPUB their standard names, since browsers
 * know few of them. `-webkit-writing-mode`, which Firefox does not know, gets
 * its standard name too.
 *
 * @see https://www.w3.org/TR/epub-33/#sec-css-prefixed
 */
export const toStandardCss = (css: string) =>
  css.includes(`-epub-`) || css.includes(`-webkit-writing-mode`)
    ? css.replace(CSS_TOKEN, toStandardToken)
    : css
