import { expect, type Page } from "@playwright/test"
import { test } from "../../utils/test"
import { openScenarioInWindow, SINGLE_PAGE_WINDOW } from "../../utils/windows"

const scenarioUrl =
  "http://localhost:3333/tests/narration/react-reader/index.html"

const getButton = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })

const getSpinner = (page: Page) => page.locator(".chakra-spinner")

const openReadAloudControls = async (page: Page) => {
  await openScenarioInWindow(page, scenarioUrl, SINGLE_PAGE_WINDOW)
  await getButton(page, "Read aloud").click()
}

const pressPlayAndWaitForSpinner = async (
  page: Page,
  nameOfPlayButton: string,
) => {
  await getButton(page, nameOfPlayButton).click()
  await expect(getSpinner(page)).toBeAttached()
}

const startVoiceAndWaitForSpinnerToGo = async (page: Page) => {
  await page.evaluate(() => {
    // The page's window is untyped: the scenario's index.tsx sets the
    // function that starts the voice of its engine.
    const { startVoiceOfTextBeingSpoken } = window as unknown as {
      startVoiceOfTextBeingSpoken: () => void
    }

    startVoiceOfTextBeingSpoken()
  })
  await expect(getSpinner(page)).not.toBeAttached()
}

const readPositionOfStatusText = async (page: Page) => {
  const box = await page.getByRole("status").boundingBox()

  if (!box) throw new Error("the Read aloud controls show no status text")

  return { x: box.x, y: box.y }
}

/**
 * Holds every CSS animation of the page at its start, also the ones to come.
 * A spec then moves an animation to a time itself, so what it reads does not
 * depend on how fast the runner is.
 */
const holdAnimationsOfPage = (page: Page) =>
  page.addStyleTag({
    content: "* { animation-play-state: paused !important; }",
  })

/**
 * Whether the spinner is seen once it has been in the page for each of
 * `times`, in ms. Hold the animations of the page before the spinner comes.
 */
const readWhetherSpinnerIsSeenAfter = (page: Page, times: number[]) =>
  getSpinner(page).evaluate((spinner, times) => {
    // The animation of the spinner itself turns it. The ones of the elements
    // around it show it.
    const animationsThatShowSpinner = document
      .getAnimations()
      .filter((animation) => {
        const animatedElement =
          animation.effect instanceof KeyframeEffect
            ? animation.effect.target
            : null

        return animatedElement !== spinner && animatedElement?.contains(spinner)
      })

    return times.map((time) => {
      for (const animation of animationsThatShowSpinner) {
        animation.currentTime = time
      }

      return spinner.checkVisibility({ opacityProperty: true })
    })
  }, times)

test.describe("Given the Read aloud controls of React Reader, and a voice that starts when the spec says so", () => {
  test("the status text keeps its place while the narration waits for its voice, plays and is paused", async ({
    page,
  }) => {
    await openReadAloudControls(page)

    const positionWhileIdle = await readPositionOfStatusText(page)

    await pressPlayAndWaitForSpinner(page, "Start reading aloud")
    const positionWhileWaitingForFirstVoice =
      await readPositionOfStatusText(page)

    await startVoiceAndWaitForSpinnerToGo(page)
    const positionWhilePlaying = await readPositionOfStatusText(page)

    await getButton(page, "Pause reading aloud").click()
    await expect(getButton(page, "Resume reading aloud")).toBeVisible()
    const positionWhilePaused = await readPositionOfStatusText(page)

    await pressPlayAndWaitForSpinner(page, "Resume reading aloud")
    const positionWhileWaitingForVoiceAgain =
      await readPositionOfStatusText(page)

    expect({
      positionWhileWaitingForFirstVoice,
      positionWhilePlaying,
      positionWhilePaused,
      positionWhileWaitingForVoiceAgain,
    }).toEqual({
      positionWhileWaitingForFirstVoice: positionWhileIdle,
      positionWhilePlaying: positionWhileIdle,
      positionWhilePaused: positionWhileIdle,
      positionWhileWaitingForVoiceAgain: positionWhileIdle,
    })
  })

  test("the spinner of a narration that waits for its voice stays hidden for the first 300 ms of the wait, then shows", async ({
    page,
  }) => {
    await openReadAloudControls(page)
    await holdAnimationsOfPage(page)
    await pressPlayAndWaitForSpinner(page, "Start reading aloud")

    expect(
      await readWhetherSpinnerIsSeenAfter(page, [0, 299, 1000]),
      "whether the spinner is seen after 0, 299 and 1000 ms",
    ).toEqual([false, false, true])
  })
})
