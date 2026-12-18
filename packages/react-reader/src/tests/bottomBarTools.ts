import { act } from "react"

const getMenuItemsOfMoreTools = () => [
  ...document.querySelectorAll<HTMLElement>(`[role="menuitem"]`),
]

const openMoreToolsMenu = async () => {
  const moreToolsButton = document.querySelector<HTMLElement>(
    `button[aria-label="More tools"]`,
  )

  if (!moreToolsButton) throw new Error(`the bottom bar has no More tools`)

  await act(async () => {
    moreToolsButton.click()
  })
}

/**
 * Picks a tool of the bottom bar where it is: its button in the bar, or its
 * item in the More tools menu.
 */
export const selectBottomBarTool = async (label: string) => {
  const buttonInBar = document.querySelector<HTMLElement>(
    `button[aria-label="${label}"]`,
  )

  if (buttonInBar) {
    await act(async () => {
      buttonInBar.click()
    })

    return
  }

  await openMoreToolsMenu()

  const menuItem = getMenuItemsOfMoreTools().find(
    (item) => item.textContent === label,
  )

  if (!menuItem) throw new Error(`the bottom bar has no tool named ${label}`)

  await act(async () => {
    menuItem.click()
  })
}

/**
 * The labels of the tools of the bottom bar: the buttons of its row of
 * tools, and the items of its More tools menu, which this opens.
 */
export const getLabelsOfBottomBarTools = async () => {
  const moreToolsButton = document.querySelector<HTMLElement>(
    `button[aria-label="More tools"]`,
  )
  const toolsRow = moreToolsButton?.parentElement
  const inBar = [...(toolsRow?.querySelectorAll(`button`) ?? [])].map(
    (button) => button.getAttribute(`aria-label`),
  )

  await openMoreToolsMenu()

  return {
    inBar,
    inMenu: getMenuItemsOfMoreTools().map((item) => item.textContent),
  }
}
