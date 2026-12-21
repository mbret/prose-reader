import { memo } from "react"
import { createPortal } from "react-dom"
import { useObserve } from "reactjrx"
import { useReader } from "../context/useReader.ts"
import { SpineItem } from "./SpineItem.tsx"

export const Spine = memo(({ children }: { children: React.ReactNode }) => {
  const reader = useReader()
  const { data: spineElement } = useObserve(
    () => reader?.book.spine.watch("element"),
    [reader],
  )
  const spineItems = reader?.book.spineItemsManager.items

  if (!spineElement) return null

  return (
    <>
      {createPortal(
        <>
          {children}
          {spineItems?.map((item) => (
            <SpineItem key={item.index} item={item} />
          ))}
        </>,
        spineElement,
      )}
    </>
  )
})
