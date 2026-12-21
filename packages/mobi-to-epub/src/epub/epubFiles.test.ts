import { describe, expect, it } from "vitest"
import { navigationDocument } from "./epubFiles.ts"

describe("navigationDocument", () => {
  it("nests the entries of a nested table of contents, and escapes labels", () => {
    expect(
      navigationDocument({
        title: "A & B",
        language: "en",
        entries: [
          {
            label: "One",
            href: "part0000.html",
            children: [
              { label: "<Two>", href: "part0000.html#x", children: [] },
            ],
          },
        ],
      }),
    ).toContain(`    <ol>
      <li><a href="part0000.html">One</a>
        <ol>
          <li><a href="part0000.html#x">&lt;Two&gt;</a></li>
        </ol>
      </li>
    </ol>`)
  })
})
