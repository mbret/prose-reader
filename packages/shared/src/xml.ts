/**
 * The text as the content of an XML or HTML element: a parser reads it back
 * as the same characters, and as no markup.
 */
export const escapeXmlText = (text: string) =>
  text.replaceAll(`&`, `&amp;`).replaceAll(`<`, `&lt;`).replaceAll(`>`, `&gt;`)

export const escapeXmlAttributeValue = (value: string) =>
  escapeXmlText(value).replaceAll(`"`, `&quot;`).replaceAll(`'`, `&apos;`)
