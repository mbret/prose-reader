import { Box, ChakraProvider } from "@chakra-ui/react"
import type { ReactNode } from "react"
import { Footer } from "../sections/Footer"
import { Header } from "../sections/Header"
import { landingSystem } from "../theme"

/**
 * A page of the website in the landing page's theme: the header and the footer
 * around its main content, which grows so that the footer stays at the bottom
 * of a short page. The hero's glow reaches past the right edge, which the page
 * clips rather than scrolls to.
 */
export const PageLayout = ({ children }: { children: ReactNode }) => (
  <ChakraProvider value={landingSystem}>
    <Box display="flex" flexDirection="column" minH="100dvh" overflowX="clip">
      <Header />
      <Box as="main" flex="1">
        {children}
      </Box>
      <Footer />
    </Box>
  </ChakraProvider>
)
