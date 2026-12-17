import { Box, type BoxProps } from "@chakra-ui/react"

/**
 * The bezel of each device, in percent of the device's width, so a device
 * keeps its look at any size.
 */
const BEZELS = {
  tablet: { width: 3.5, radius: 6 },
  phone: { width: 4, radius: 13 },
}

type Device = keyof typeof BEZELS

/** A screenshot of the demo on the screen of a tablet or a phone. */
export const DeviceFrame = ({
  device,
  children,
  ...props
}: BoxProps & { device: Device }) => {
  const bezel = BEZELS[device]

  return (
    <Box css={{ containerType: "inline-size" }} {...props}>
      <Box
        position="relative"
        p={`${bezel.width}cqi`}
        rounded={`${bezel.radius}cqi`}
        bg="ink"
        boxShadow="0 30px 50px -24px rgba(28, 26, 23, 0.45), inset 0 0 0 1px rgba(255, 255, 255, 0.08)"
      >
        <Box
          aria-hidden
          position="absolute"
          top={`${bezel.width / 2}cqi`}
          left="50%"
          translate="-50% -50%"
          boxSize="1.2cqi"
          minW="3px"
          minH="3px"
          rounded="full"
          bg="whiteAlpha.300"
        />
        <Box
          rounded={`${bezel.radius - bezel.width}cqi`}
          overflow="hidden"
          bg="bg"
        >
          {children}
        </Box>
      </Box>
    </Box>
  )
}
