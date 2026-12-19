import { describe, expect, it } from "vitest"
import { createArchiveFromText } from "./createArchiveFromText.ts"

describe(`createArchiveFromText`, () => {
  it(`names the archive after the text's file`, async () => {
    const archive = await createArchiveFromText(`Hello`, { name: `story.txt` })

    expect(archive.filename).toBe(`story.txt`)
  })

  it(`gives no file name to a text that has none`, async () => {
    const archive = await createArchiveFromText(`Hello`)

    expect(archive.filename).toBeUndefined()
  })

  it(`types the text as plain text when only its direction is given`, async () => {
    const archive = await createArchiveFromText(`Hello`, { direction: `rtl` })

    expect(archive.encodingFormat).toBe(`text/plain`)
  })
})
