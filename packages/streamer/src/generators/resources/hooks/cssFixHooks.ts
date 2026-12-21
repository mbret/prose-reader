import { createTextResourceHook } from "./createTextResourceHook.ts"
import { toStandardCss } from "./toStandardCss.ts"

/**
 * A comment, a CDATA section, a `style` element up to its end tag, or the start
 * tag of another element.
 */
const MARKUP_WITH_STYLES =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|(<((?:[\w-]+:)?style)(?=[\s>])(?:[^>]*[^/>])?>)([\s\S]*?)(?=<\/\2\s*>)|<[a-z](?:"[^"]*"|'[^']*'|[^"'>])*>/gi

/** The value of an attribute, after the name when it is `style`. */
const ATTRIBUTE_VALUE = /(\sstyle\s*=\s*)?("[^"]*"|'[^']*')/gi

const withStandardStyleAttribute = (startTag: string) =>
  startTag.replace(
    ATTRIBUTE_VALUE,
    (attribute, styleName: string | undefined, quotedValue: string) => {
      if (styleName === undefined) return attribute

      const quote = quotedValue.charAt(0)

      return `${styleName}${quote}${toStandardCss(quotedValue.slice(1, -1))}${quote}`
    },
  )

const withStandardStyles = (markup: string) =>
  markup.replace(
    MARKUP_WITH_STYLES,
    (match, styleStartTag: string | undefined, _name, css: string) => {
      if (styleStartTag !== undefined) {
        return `${styleStartTag}${toStandardCss(css)}`
      }

      return match.startsWith(`<!`) ? match : withStandardStyleAttribute(match)
    },
  )

/**
 * Leaves the file as it is when there is nothing to fix. Its text was decoded
 * as UTF-8, which is not the encoding of every file.
 */
const onlyWhenChanged =
  (fix: (body: string) => string) =>
  (body: string): string | undefined => {
    const fixedBody = fix(body)

    return fixedBody === body ? undefined : fixedBody
  }

export const styleSheetFixHook = createTextResourceHook(
  [`.css`],
  onlyWhenChanged(toStandardCss),
)

export const documentStylesFixHook = createTextResourceHook(
  [`.xhtml`, `.html`, `.htm`, `.xml`, `.svg`],
  onlyWhenChanged(withStandardStyles),
)
