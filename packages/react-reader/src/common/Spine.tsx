import { memo } from "react"
import { createPortal } from "react-dom"
import { useObserve } from "reactjrx"
import { useBook } from "../context/useBook.ts"
import { SpineItem } from "./SpineItem.tsx"

export const Spine = memo(({ children }: { children: React.ReactNode }) => {
  const book = useBook()
  const { data: spineElement } = useObserve(
    () => book?.spine.watch("element"),
    [book],
  )
  const spineItems = book?.spineItemsManager.items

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
