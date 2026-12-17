import { Spinner, Stack, Text } from "@chakra-ui/react"
import { SERVICE_WORKER_SUPPORTED } from "../serviceWorker/registerServiceWorker"

export const BookLoading = ({
  waitingForServiceWorker,
}: {
  waitingForServiceWorker: boolean
}) => {
  return (
    <Stack
      position="absolute"
      inset={0}
      alignItems="center"
      justifyContent="center"
      gap={3}
      px={4}
      textAlign="center"
      bg="bg"
      color="fg"
    >
      <Spinner size="lg" color="fg.muted" borderWidth="3px" />
      <Text fontWeight="medium">Opening the book</Text>
      {waitingForServiceWorker && (
        <Text fontSize="sm" color="fg.muted" maxW="md">
          {SERVICE_WORKER_SUPPORTED
            ? `The service worker is still loading. This can take a moment on some
          browsers. If it takes an unexpectedly long time, try reloading the
          page.`
            : `This browser does not support service workers, which the demo needs
          to stream books.`}
        </Text>
      )}
    </Stack>
  )
}
