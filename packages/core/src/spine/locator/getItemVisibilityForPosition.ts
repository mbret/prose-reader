import type { ViewportSlicePosition } from "../../viewport/types.ts"

const isItemVisibleByThresholdForPosition = ({
  itemHeight,
  itemWidth,
  visibleWidthOfItem,
  visibleHeightOfItem,
  threshold,
}: {
  itemWidth: number
  visibleWidthOfItem: number
  visibleHeightOfItem: number
  itemHeight: number
  threshold:
    | { type: "percentage"; value: number }
    | { type: "pixels"; value: number }
}) => {
  const visibleWidthRatioOfSpineItem = visibleWidthOfItem / itemWidth
  const visibleHeightRatioOfSpineItem = visibleHeightOfItem / itemHeight

  const isItemVisibleEnough =
    threshold.type === "percentage"
      ? visibleWidthRatioOfSpineItem >= threshold.value &&
        visibleHeightRatioOfSpineItem >= threshold.value
      : visibleWidthOfItem >= threshold.value &&
        visibleHeightOfItem >= threshold.value

  return isItemVisibleEnough
}

const isItemVisibleOnScreenByThresholdForPosition = ({
  visibleWidthOfItem,
  visibleHeightOfItem,
  threshold,
  viewportPosition,
}: {
  visibleWidthOfItem: number
  visibleHeightOfItem: number
  threshold:
    | { type: "percentage"; value: number }
    | { type: "pixels"; value: number }
  viewportPosition: ViewportSlicePosition
}) => {
  const widthRatioOfSpaceTakenInScreen =
    visibleWidthOfItem / viewportPosition.width

  const heightRatioOfSpaceTakenInScreen =
    visibleHeightOfItem / viewportPosition.height

  const isItemVisibleEnoughOnScreen =
    threshold.type === "percentage"
      ? heightRatioOfSpaceTakenInScreen >= threshold.value &&
        widthRatioOfSpaceTakenInScreen >= threshold.value
      : visibleHeightOfItem >= threshold.value &&
        visibleWidthOfItem >= threshold.value

  return isItemVisibleEnoughOnScreen
}

/**
 * Will check whether a spine item is visible on screen
 * by either:
 *
 * - reach the threshold of visibility on screen
 * - reach the threshold of visibility relative to itself
 *
 * This cover the items that are completely visible on screen
 * but too small to reach the threshold of visibility on screen.
 * (we see them entirely but they are maybe too small on screen).
 *
 * Then will cover items that are cut on screen but we see them enough
 * on the screen to consider them.
 */
export const getItemVisibilityForPosition = ({
  itemPosition: {
    bottom,
    left,
    right,
    top,
    width: itemWidth,
    height: itemHeight,
  },
  threshold,
  viewportPosition,
  restrictToScreen,
}: {
  itemPosition: {
    right: number
    left: number
    bottom: number
    top: number
    height: number
    width: number
  }
  viewportPosition: ViewportSlicePosition
  threshold:
    | { type: "percentage"; value: number }
    | { type: "pixels"; value: number }
  restrictToScreen?: boolean
}) => {
  const visibleWidthOfItem = Math.max(
    0,
    Math.min(right, viewportPosition.right) -
      Math.max(left, viewportPosition.left),
  )

  const visibleHeightOfItem = Math.max(
    0,
    Math.min(bottom, viewportPosition.bottom) -
      Math.max(top, viewportPosition.top),
  )

  const itemIsOnTheOuterEdge =
    visibleWidthOfItem <= 0 || visibleHeightOfItem <= 0

  if (itemIsOnTheOuterEdge) return { visible: false }

  const isItemVisibleEnoughOnScreen =
    isItemVisibleOnScreenByThresholdForPosition({
      threshold,
      visibleHeightOfItem,
      visibleWidthOfItem,
      viewportPosition,
    })

  if (restrictToScreen) {
    return { visible: isItemVisibleEnoughOnScreen }
  }

  const isItemVisibleEnough = isItemVisibleByThresholdForPosition({
    itemHeight,
    itemWidth,
    threshold,
    visibleHeightOfItem,
    visibleWidthOfItem,
  })

  return {
    visible: isItemVisibleEnough || isItemVisibleEnoughOnScreen,
  }
}
