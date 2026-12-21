import { BehaviorSubject, firstValueFrom, skip } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { BookContext } from "../book/BookContext.ts"
import { CfiManager } from "../cfi/index.ts"
import { Context } from "../context/Context.ts"
import { HookManager } from "../hooks/HookManager.ts"
import { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import { Spine } from "../spine/Spine.ts"
import { SpineItemsManager } from "../spine/SpineItemsManager.ts"
import { SpinePosition } from "../spine/types.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
  waitFor,
} from "../tests/utils.ts"
import { Viewport } from "../viewport/Viewport.ts"
import { createNavigator } from "./Navigator.ts"
import { mockSpineItemsLayout } from "./tests/utils.ts"
import type { InternalNavigationEntry } from "./types.ts"

const createNavigatorContext = (numberOfItems = 0) => {
  const context = new Context()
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
  const cfi = new CfiManager(hookManager, spineItemsManager)
  const spine = new Spine(
    context,
    bookContext,
    spineItemsManager,
    settings,
    viewport,
  )
  const navigator = createNavigator({
    cfi,
    context,
    bookContext,
    settings,
    spineItemsManager,
    hookManager,
    spine,
    viewport,
  })

  vi.spyOn(viewport.value.element, "clientWidth", "get").mockReturnValue(100)
  vi.spyOn(viewport.value.element, "clientHeight", "get").mockReturnValue(100)

  viewport.layout()

  return {
    navigator,
    context,
    settings,
    spineItemsManager,
    hookManager,
    spine,
    viewport,
  }
}

describe(`Given unloaded book`, () => {
  describe("Given invalid navigation position", () => {
    it(`should return safe edge position`, async () => {
      const { navigator } = createNavigatorContext()
      const navigations: InternalNavigationEntry[] = []

      const sub = navigator.internalNavigator.navigationSubject
        .pipe(skip(1))
        .subscribe((navigation) => {
          navigations.push(navigation)
        })

      navigator.navigate({
        target: {
          type: "position",
          value: new SpinePosition({
            x: -10,
            y: -20,
          }),
        },
      })

      await waitFor(100)

      sub.unsubscribe()

      expect(navigations.length).toBe(1)
      expect(navigations[0]).toMatchObject({
        position: { x: 0, y: 0 },
        meta: {
          triggeredBy: "user",
        },
        type: "api",
      })
    })
  })
})

describe(`Given loaded book`, () => {
  describe("Given navigate() with a position past the end of the book", () => {
    it.each([
      ["paginated", "controlled" as const],
      ["scrollable", "scrollable" as const],
    ])(
      `should clamp to viewport-flush position in %s mode and preserve the raw request`,
      async (_label, computedPageTurnMode) => {
        const { spine, settings, navigator, spineItemsManager } =
          createNavigatorContext(2)

        settings.update({ pageTurnMode: computedPageTurnMode })

        const navigations: InternalNavigationEntry[] = []

        mockSpineItemsLayout(100, spine, spineItemsManager)

        spine.layout()

        await firstValueFrom(spine.layout$)

        const sub = navigator.internalNavigator.navigationSubject
          .pipe(skip(1))
          .subscribe((navigation) => {
            navigations.push(navigation)
          })

        navigator.navigate({
          target: {
            type: "position",
            value: new SpinePosition({ x: 9999, y: 0 }),
          },
        })

        await waitFor(100)

        sub.unsubscribe()

        expect(navigations.length).toBe(1)
        expect(navigations[0]).toMatchObject({
          position: { x: 100, y: 0 },
          requestedPosition: { x: 9999, y: 0 },
          meta: { triggeredBy: "user" },
          type: "api",
        })
      },
    )
  })

  describe("Given two consecutive user navigations resolving to the same position in scrollable mode", () => {
    // Regression: with the thumbnail/zoom toggle in scrollable mode, the
    // second call resolved to the same spine position as the first but
    // needed a different DOM scroll because the scale factor changed in
    // between. A `position`-equality short-circuit before the active mode
    // controller dropped the second call and the user landed on the wrong page.
    it("should forward both to scrollNavigationController.navigate", async () => {
      const { spine, settings, navigator, spineItemsManager } =
        createNavigatorContext(2)

      settings.update({ pageTurnMode: "scrollable" })

      mockSpineItemsLayout(100, spine, spineItemsManager)

      spine.layout()

      await firstValueFrom(spine.layout$)

      const scrollControllerNavigateSpy = vi.spyOn(
        navigator.scrollNavigationController,
        "navigate",
      )

      navigator.navigate({
        target: { type: "position", value: new SpinePosition({ x: 0, y: 50 }) },
      })

      await waitFor(50)

      navigator.navigate({
        target: { type: "position", value: new SpinePosition({ x: 0, y: 50 }) },
      })

      await waitFor(50)

      expect(scrollControllerNavigateSpy).toHaveBeenCalledTimes(2)
    })
  })
})
