import { BehaviorSubject } from "rxjs"
import { describe, expect, it } from "vitest"
import { BookContext } from "../book/BookContext.ts"
import { Context } from "../context/Context.ts"
import { HookManager } from "../hooks/HookManager.ts"
import { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
} from "../tests/utils.ts"
import { Viewport } from "../viewport/Viewport.ts"
import { SpineItemsManager } from "./SpineItemsManager.ts"

const createManager = (numberOfItems: number, ownerDocument?: Document) => {
  const context = new Context(ownerDocument)
  const bookContext = new BookContext({
    manifest: createTestManifest({
      spineItems: createTestManifestSpineItems(numberOfItems),
    }),
  })
  const bookContext$ = new BehaviorSubject(bookContext)
  const settings = new ReaderSettingsManager({}, bookContext$)
  const hookManager = new HookManager()
  const viewport = new Viewport(context, bookContext$, settings)
  const spineItemsManager = new SpineItemsManager(
    context,
    bookContext,
    settings,
    hookManager,
    viewport,
  )

  return { spineItemsManager, hookManager }
}

describe("items", () => {
  it("should build one detached item per manifest spine item at construction", () => {
    const { spineItemsManager } = createManager(3)

    expect(spineItemsManager.items).toHaveLength(3)
    expect(spineItemsManager.items.map(({ item }) => item.id)).toEqual([
      "item-0",
      "item-1",
      "item-2",
    ])
    expect(
      spineItemsManager.items.every(
        (item) => item.element.parentElement === null,
      ),
    ).toBe(true)
  })
})

describe("get", () => {
  it("should resolve by numeric index and by id", () => {
    const { spineItemsManager } = createManager(3)

    expect(spineItemsManager.get(1)).toBe(spineItemsManager.items[1])
    expect(spineItemsManager.get("item-2")).toBe(spineItemsManager.items[2])
    expect(spineItemsManager.get(undefined)).toBeUndefined()
  })
})

describe("getSpineItemIndex", () => {
  it("should return the stored index for each item in order", () => {
    const { spineItemsManager } = createManager(3)
    const items = spineItemsManager.items

    expect(spineItemsManager.getSpineItemIndex(items[0])).toBe(0)
    expect(spineItemsManager.getSpineItemIndex(items[1])).toBe(1)
    expect(spineItemsManager.getSpineItemIndex(items[2])).toBe(2)
  })

  it("should resolve by numeric index and by id", () => {
    const { spineItemsManager } = createManager(3)

    expect(spineItemsManager.getSpineItemIndex(1)).toBe(1)
    expect(spineItemsManager.getSpineItemIndex("item-2")).toBe(2)
    expect(spineItemsManager.getSpineItemIndex(undefined)).toBeUndefined()
  })
})

describe("attach", () => {
  it("should run hooks registered after construction, before appending", () => {
    const { spineItemsManager, hookManager } = createManager(1)
    const parent = document.createElement("div")
    const hookCalls: Array<{ id: string; parentAtHookTime: unknown }> = []

    hookManager.register(
      "item.onBeforeContainerAttach",
      ({ element, item }) => {
        hookCalls.push({ id: item.id, parentAtHookTime: element.parentElement })
      },
    )

    spineItemsManager.items.forEach((item) => {
      item.attach(parent)
    })

    expect(hookCalls).toEqual([{ id: "item-0", parentAtHookTime: null }])
    expect(spineItemsManager.items[0]?.element.parentElement).toBe(parent)
  })

  it("builds the container in the reader's document so hooks see it immediately", () => {
    const foreignDocument = document.implementation.createHTMLDocument()
    const { spineItemsManager, hookManager } = createManager(1, foreignDocument)
    const parent = foreignDocument.createElement("div")
    const ownerDocumentsAtHookTime: Document[] = []

    hookManager.register("item.onBeforeContainerAttach", ({ element }) => {
      ownerDocumentsAtHookTime.push(element.ownerDocument)
    })

    const item = spineItemsManager.items[0]

    // the container is born in the reader's document, before any attach
    expect(item?.element.ownerDocument).toBe(foreignDocument)

    item?.attach(parent)

    expect(ownerDocumentsAtHookTime).toEqual([foreignDocument])
    expect(item?.element.parentElement).toBe(parent)
  })
})

describe("destroy", () => {
  it("should destroy its items", () => {
    const { spineItemsManager } = createManager(3)
    const parent = document.createElement("div")
    const items = spineItemsManager.items

    items.forEach((item) => {
      item.attach(parent)
    })

    expect(items.every((item) => item.element.parentElement === parent)).toBe(
      true,
    )

    spineItemsManager.destroy()

    expect(items.every((item) => item.element.parentElement === null)).toBe(
      true,
    )
  })
})
