import { Button, Spinner, Stack, Text } from "@chakra-ui/react"

export const BookLoading = ({
  waitsForServiceWorker,
  onOpenWithoutServiceWorker,
}: {
  waitsForServiceWorker: boolean
  onOpenWithoutServiceWorker: () => void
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
      {waitsForServiceWorker && (
        <>
          <Text fontSize="sm" color="fg.muted" maxW="md">
            The service worker is still loading. This can take a moment on some
            browsers. If it takes an unexpectedly long time, try reloading the
            page, or open the book without the service worker.
          </Text>
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenWithoutServiceWorker}
          >
            Open without the service worker
          </Button>
        </>
      )}
    </Stack>
  )
}
