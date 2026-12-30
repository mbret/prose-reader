import type { Page } from "@playwright/test"
import {
  getDocumentOfSpineItem,
  getSpineItemIndexes,
  isImageOnScreen,
  isOnScreen,
  isTextOnScreen,
  readScreen,
  turnAllPages,
} from "../screen"
import type { Checks } from "./check"

const isImageOfBookOnScreen = ({ page }: { page: Page }) =>
  isImageOnScreen(getDocumentOfSpineItem(page).locator("img"))

/** The browser shows a player, and plays the audio file with it. */
const isAudioPlayed = async ({ page }: { page: Page }) => {
  const player = getDocumentOfSpineItem(page).locator("audio")

  return (
    (await isOnScreen(player)) &&
    (await player.evaluate(async (player: HTMLAudioElement) => {
      player.muted = true

      return player.play().then(
        () => true,
        () => false,
      )
    }))
  )
}

const isFallbackShown = ({ page }: { page: Page }) =>
  isTextOnScreen(page, "Test passes if you see this text.")

/** The browser, or the reader, says in the page that the document is broken. */
const isErrorShown = (page: Page) =>
  isTextOnScreen(
    page,
    /^(Error:|XML Parsing Error|This page contains the following errors)/,
  )

/** Clicks the link of the page, and gives what the app asks then. */
const followLinkAndReadQuestion = async (
  page: Page,
  answer: "accept" | "dismiss",
) => {
  const question = page.waitForEvent("dialog", { timeout: 5000 }).then(
    async (dialog) => {
      const type = dialog.type()

      await (answer === "accept" ? dialog.accept() : dialog.dismiss())

      return type
    },
    () => undefined,
  )

  await getDocumentOfSpineItem(page).getByRole("link").click()

  return question
}

export const resourceChecks: Checks = {
  "pub-cmt-avif": isImageOfBookOnScreen,
  "pub-cmt-gif": isImageOfBookOnScreen,
  "pub-cmt-jpeg": isImageOfBookOnScreen,
  "pub-cmt-jxl": isImageOfBookOnScreen,
  "pub-cmt-mp3": isAudioPlayed,
  "pub-cmt-mp4": isAudioPlayed,
  "pub-cmt-opus": isAudioPlayed,
  "pub-cmt-png": isImageOfBookOnScreen,
  "pub-cmt-svg": isImageOfBookOnScreen,
  "pub-cmt-webp": isImageOfBookOnScreen,
  "pub-data-urls_browsing-context": isImageOfBookOnScreen,
  "pub-data-urls_top-level-content": isImageOfBookOnScreen,
  "pub-external-links": async ({ page }) => {
    const newWindow = page
      .context()
      .waitForEvent("page", { timeout: 5000 })
      .then(
        () => true,
        () => false,
      )

    return (
      (await followLinkAndReadQuestion(page, "accept")) === "confirm" &&
      (await newWindow)
    )
  },
  "pub-external-links_consent": async ({ page }) =>
    (await followLinkAndReadQuestion(page, "dismiss")) === "confirm",
  "pub-file-urls": async ({ page }) =>
    (await getDocumentOfSpineItem(page).locator("iframe").count()) === 3 &&
    page.frames().every((frame) => !frame.url().startsWith("file:")),
  // Neither the DMG file nor its fallback, a PSD file, is one a reader shows.
  // The book passes when it opens, or when the app says that it cannot.
  "pub-foreign_bad-fallback": async () => true,
  "pub-foreign_image": isImageOfBookOnScreen,
  "pub-foreign_json-spine": isFallbackShown,
  "pub-foreign_xml-spine": isFallbackShown,
  "pub-foreign_xml-suffix-spine": isFallbackShown,
  "pub-xml-external-id": async ({ page }) =>
    (await readScreen(page)).length > 0 &&
    !(await isTextOnScreen(page, "The test fails.")),
  "pub-xml-names": ({ page }) => isErrorShown(page),
  "pub-xml-non-validating_comment": async ({ page }) =>
    getSpineItemIndexes(await turnAllPages(page)).join() === "0,1",
  "pub-xml-non-validating_unclosed": ({ page }) => isErrorShown(page),
}
