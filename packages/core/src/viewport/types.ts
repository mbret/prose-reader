import type { SpinePosition, UnboundSpinePosition } from "../spine/types.ts"

/**
 * This correspond to a visible slice of the viewport
 * with its coordinate and size. This is not a navigable position
 * nor a spine position. It could be navigable and could be a valid
 * spine position but its intent is different and usually to deduce
 * visible elements on screen for example.
 *
 * This is mostly useful when the viewport is scaled up / down. If there was
 * no scale this would be the equivalent of spine position + viewport
 *
 * You can also see it as a superposition of a spine position and a viewport creating
 * a new position + its spanning size
 */
export class ViewportSlicePosition extends DOMRect {
  public readonly __symbol = Symbol(`ViewportPosition`)

  static from(rect: {
    x: number
    y: number
    width: number
    height: number
  }): ViewportSlicePosition

  static from(
    position: SpinePosition | UnboundSpinePosition,
    size: { width: number; height: number },
  ): ViewportSlicePosition

  static from(
    positionOrRect:
      | SpinePosition
      | UnboundSpinePosition
      | { x: number; y: number; width: number; height: number },
    size?: { width: number; height: number },
  ): ViewportSlicePosition {
    if (size) {
      // Second overload: position and size
      const position = positionOrRect as SpinePosition
      return new ViewportSlicePosition(
        position.x,
        position.y,
        size.width,
        size.height,
      )
    }
    // First overload: rect with x, y, width, height
    const rect = positionOrRect as {
      x: number
      y: number
      width: number
      height: number
    }
    return new ViewportSlicePosition(rect.x, rect.y, rect.width, rect.height)
  }
}
