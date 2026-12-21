import { describe, expect, it } from "vitest"
import { parseOpf } from "./parse.ts"
import { resolveManifestFallbacks } from "./resolveManifestFallbacks.ts"

/** The id of the item to use, by the uri of the file it replaces. */
const resolveIdsOfFallbacks = (manifestItems: string) =>
  Object.fromEntries(
    [
      ...resolveManifestFallbacks({
        opf: parseOpf(
          `<package xmlns="http://www.idpf.org/2007/opf"><manifest>${manifestItems}</manifest></package>`,
        ),
        basePath: `OEBPS`,
      }),
    ].map(([uri, { id }]) => [uri, id]),
  )

describe(`resolveManifestFallbacks`, () => {
  it(`replaces a file that some browsers cannot show with its fallback`, () => {
    expect(
      resolveIdsOfFallbacks(
        `<item id="star" href="images/the%20star.psd" media-type="image/psd" fallback="star-png"/>` +
          `<item id="star-png" href="star.png" media-type="image/png"/>`,
      ),
    ).toEqual({ "OEBPS/images/the star.psd": `star-png` })
  })

  it(`goes down the chain to the first item that all browsers show`, () => {
    expect(
      resolveIdsOfFallbacks(
        `<item id="a" href="a.xml" media-type="application/x-dtbook+xml" fallback="b"/>` +
          `<item id="b" href="b.pdf" media-type="application/pdf" fallback="c"/>` +
          `<item id="c" href="c.xhtml" media-type="application/xhtml+xml" fallback="d"/>` +
          `<item id="d" href="d.png" media-type="image/png"/>`,
      ),
    ).toEqual({ "OEBPS/a.xml": `c`, "OEBPS/b.pdf": `c` })
  })

  it.each([
    [`a core media type`, `image/png`],
    [`a core media type with a parameter`, `audio/ogg; codecs=opus`],
    [`a video, whatever its format`, `video/x-matroska`],
  ])(`keeps %s that has a fallback`, (_, mediaType) => {
    expect(
      resolveIdsOfFallbacks(
        `<item id="a" href="a" media-type="${mediaType}" fallback="b"/>` +
          `<item id="b" href="b.xhtml" media-type="application/xhtml+xml"/>`,
      ),
    ).toEqual({})
  })

  it(`keeps a file whose chain holds nothing that all browsers show`, () => {
    expect(
      resolveIdsOfFallbacks(
        `<item id="a" href="a.dmg" media-type="application/octet-stream" fallback="b"/>` +
          `<item id="b" href="b.psd" media-type="image/psd" fallback="missing"/>`,
      ),
    ).toEqual({})
  })

  it(`stops at an item it has already seen`, () => {
    expect(
      resolveIdsOfFallbacks(
        `<item id="a" href="a.psd" media-type="image/psd" fallback="b"/>` +
          `<item id="b" href="b.tiff" media-type="image/tiff" fallback="a"/>`,
      ),
    ).toEqual({})
  })
})
