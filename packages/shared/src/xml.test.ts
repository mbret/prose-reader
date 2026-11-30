import { describe, expect, it } from "vitest"
import { escapeXmlAttributeValue, escapeXmlText } from "./xml.ts"

describe("escapeXmlAttributeValue", () => {
  it("should escape characters that are special in XML attributes", () => {
    expect(escapeXmlAttributeValue(`cover & "quote" 'apos' <tag>.jpg`)).toBe(
      `cover &amp; &quot;quote&quot; &apos;apos&apos; &lt;tag&gt;.jpg`,
    )
  })
})

describe("escapeXmlText", () => {
  it("should escape the characters that are markup in the text of an element, and keep its quotes", () => {
    expect(escapeXmlText(`if (a<b && c>d) "quote" 'apos' &amp;`)).toBe(
      `if (a&lt;b &amp;&amp; c&gt;d) "quote" 'apos' &amp;amp;`,
    )
  })
})
