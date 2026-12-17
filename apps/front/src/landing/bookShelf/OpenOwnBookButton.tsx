import { Button, type ButtonProps } from "@chakra-ui/react"
import { useEffect, useRef, useState } from "react"
import { LuFolderOpen } from "react-icons/lu"
import { DEMO_BASE_PATH } from "../../constants"
import { keepUploadedBook, OPENABLE_BOOK_EXTENSIONS } from "../../demoBooks"

/**
 * Opens a book from the visitor's device in the demo. The demo's streamer
 * reads it from the browser's storage, where the demo also lists it under
 * "Your books".
 */
export const OpenOwnBookButton = (props: ButtonProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isOpeningBook, setIsOpeningBook] = useState(false)

  useEffect(function stopOpeningWhenTheVisitorComesBack() {
    /**
     * The browser can restore the page from its cache when the visitor goes
     * back from the demo, with the button still opening the book.
     */
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsOpeningBook(false)
    }

    window.addEventListener("pageshow", onPageShow)

    return () => window.removeEventListener("pageshow", onPageShow)
  }, [])

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept={OPENABLE_BOOK_EXTENSIONS}
        hidden
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0]

          // Picking the same file again must open it again.
          event.currentTarget.value = ""

          if (!file) return

          setIsOpeningBook(true)

          const readerRoute = await keepUploadedBook(file)

          window.location.assign(`${DEMO_BASE_PATH}${readerRoute}`)
        }}
      />
      <Button
        loading={isOpeningBook}
        loadingText="Opening the book"
        onClick={() => fileInputRef.current?.click()}
        {...props}
      >
        <LuFolderOpen aria-hidden />
        Open your own book
      </Button>
    </>
  )
}
