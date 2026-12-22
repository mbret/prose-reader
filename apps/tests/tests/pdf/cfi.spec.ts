import { expect } from "@playwright/test"
import { waitForSpineItemReady } from "../utils"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"

test.describe("Given headless rendering", () => {
  /**
   * @case Got a wrong CFI when searching for "Introduction". Because I was
   * adding a text layer div to the body. However we use the body as text layer in non headless.
   * Resulting in a extra layer and wrong CFI.
   */
  test("should return correct CFI", async ({ page }) => {
    await page.setViewportSize({
      width: 400,
      height: 600,
    })

    await page.goto("http://localhost:3333/tests/pdf/index.html")

    await waitForSpineItemReady(page, [0])

    const cfi = await (await getReader(page)).evaluate(async (reader) => {
      const spineItem = reader.spine.spineItemsManager.get(0)

      if (!spineItem) throw new Error("Spine item not found")

      // biome-ignore lint/suspicious/noExplicitAny: TODO
      const headlessDocument = await (window as any).lastValueFrom(
        spineItem.renderer.renderHeadless(),
      )

      if (!headlessDocument) throw new Error("Headless document not found")

      // Simple function to find text node containing "Introduction"
      const findTextNode = (
        node: Node,
      ): { textNode: Text; offset: number } | null => {
        // If it's a text node, check if it contains "Introduction"
        if (node.nodeType === 3) {
          // Text node
          const textContent = node.textContent || ""
          const index = textContent.toLowerCase().indexOf("introduction")
          if (index >= 0) {
            return { textNode: node as Text, offset: index }
          }
        }

        // Recursively check child nodes
        for (const child of node.childNodes) {
          const result = findTextNode(child)
          if (result) return result
        }

        return null
      }

      const result = findTextNode(headlessDocument)

      if (!result) {
        throw new Error("Introduction text not found")
      }

      const { textNode, offset } = result

      // Create a range for the "Introduction" text
      const range = headlessDocument.createRange()
      range.setStart(textNode, offset)
      range.setEnd(textNode, offset + "introduction".length)

      return reader.cfi.generateCfiFromRange(range, spineItem.item)
    })

    expect(cfi).toBe("epubcfi(/6/2[page-0]!/4/14/1,:0,:12)")
  })
})
