import { createTextResourceHook } from "./createTextResourceHook.ts"
import { toStandardCss } from "./toStandardCss.ts"

const STYLE_ELEMENT =
  /(<((?:[\w-]+:)?style)(?=[\s>])(?:[^>]*[^/>])?>)([\s\S]*?)(?=<\/\2\s*>)/gi

/**
 * `<` is always escaped in the text of a document, so what follows one, up to
 * the next `<` or `>`, is in a tag.
 */
const STYLE_ATTRIBUTE = /(<[^<>]*\sstyle\s*=\s*(["']))([\s\S]*?)(?=\2)/gi

const withStandardStyles = (markup: string) =>
  markup
    .replace(
      STYLE_ELEMENT,
      (_, startTag: string, _name: string, css: string) =>
        `${startTag}${toStandardCss(css)}`,
    )
    .replace(
      STYLE_ATTRIBUTE,
      (_, tagBeforeCss: string, _quote: string, css: string) =>
        `${tagBeforeCss}${toStandardCss(css)}`,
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
