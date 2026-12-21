import { describe, expect, it, vi } from "vitest"
import { bytesToBinaryString } from "../container/bytes.ts"
import type { Kf8Position } from "../container/ncx.ts"
import { renderKf8Markup } from "./kf8Markup.ts"

const hrefs = {
  hrefOfKf8Position: async ({ fragmentIndex, offset }: Kf8Position) =>
    `part${fragmentIndex}.xhtml#at${offset}`,
  hrefOfResource: (resourceIndex: number) =>
    resourceIndex === 3 ? "images/00003.png" : undefined,
  hrefOfFlow: (flowIndex: number) =>
    flowIndex === 1 ? "flows/0001.css" : undefined,
}

describe("renderKf8Markup", () => {
  it("gives an element its aid as an id, unless it has an id", async () => {
    expect(
      await renderKf8Markup(
        '<p class="x" aid="1A">a</p><h2 id="marche" aid="5">b</h2><p data-aid="7" AID=\'2\'>c</p><h3 aid="6" id="first">d</h3><p aid="a-b" class="y">e</p>',
        hrefs,
      ),
    ).toBe(
      '<p class="x" id="aid-1A">a</p><h2 id="marche">b</h2><p data-aid="7" id="aid-2">c</p><h3 id="first">d</h3><p class="y">e</p>',
    )
  })

  it("reads an aid only as an attribute, not in the value of another one", async () => {
    expect(
      await renderKf8Markup(
        '<img alt="see aid=3 here" aid="5" src="a.png"/><p title=\'aid="9"\'>x</p>',
        hrefs,
      ),
    ).toBe(
      '<img alt="see aid=3 here" id="aid-5" src="a.png"/><p title=\'aid="9"\'>x</p>',
    )
  })

  it("keeps the bytes of a UTF-8 character before a removed aid", async () => {
    const binaryStringOf = (text: string) =>
      bytesToBinaryString(new TextEncoder().encode(text))

    expect(
      await renderKf8Markup(
        binaryStringOf('<p id="x" title=voilà aid="1">a</p>'),
        hrefs,
      ),
    ).toBe(binaryStringOf('<p id="x" title=voilà>a</p>'))
  })

  it("turns kindle: URIs into the hrefs of their files, in markup and in CSS", async () => {
    expect(
      await renderKf8Markup(
        '<link href="kindle:flow:0001?mime=text/css"/><a href="kindle:pos:fid:000A:off:000000001L">x</a><img src="kindle:embed:0003?mime=image/png"/><style>p { background: url(kindle:embed:0003) }</style>',
        hrefs,
      ),
    ).toBe(
      '<link href="flows/0001.css"/><a href="part10.xhtml#at53">x</a><img src="images/00003.png"/><style>p { background: url(images/00003.png) }</style>',
    )
  })

  it("resolves each position once, in base 32", async () => {
    const hrefOfKf8Position = vi.fn(hrefs.hrefOfKf8Position)

    await renderKf8Markup(
      '<a href="kindle:pos:fid:0004:off:000000001L"></a><a href="kindle:pos:fid:0004:off:000000001L"></a><a href="kindle:pos:fid:000V:off:0000000010"></a>',
      { ...hrefs, hrefOfKf8Position },
    )

    expect(hrefOfKf8Position.mock.calls).toEqual([
      [{ fragmentIndex: 4, offset: 53 }],
      [{ fragmentIndex: 31, offset: 32 }],
    ])
  })

  it("keeps a kindle: URI whose file does not exist", async () => {
    expect(
      await renderKf8Markup(
        '<img src="kindle:embed:0009?mime=image/png"/>',
        hrefs,
      ),
    ).toBe('<img src="kindle:embed:0009?mime=image/png"/>')
  })
})
