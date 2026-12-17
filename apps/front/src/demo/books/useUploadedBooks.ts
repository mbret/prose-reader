import { useQuery } from "@tanstack/react-query"
import localforage from "localforage"
import { getReaderRouteOfUploadedBook } from "../../demoBooks"

/**
 * The books the user opened from their device, which the demo keeps in the
 * browser's storage under their file name.
 */
export const useUploadedBooks = () => {
  return useQuery({
    queryKey: ["uploadedBooks"],
    queryFn: async () => {
      const names = await localforage.keys()

      return names.map((name) => ({
        name,
        readerRoute: getReaderRouteOfUploadedBook(name),
      }))
    },
  })
}
