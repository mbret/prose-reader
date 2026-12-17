import {
  Box,
  Button,
  CloseButton,
  Drawer,
  Flex,
  IconButton,
  Link,
  type LinkProps,
  Portal,
  Stack,
} from "@chakra-ui/react"
import { useState } from "react"
import { LuMenu } from "react-icons/lu"
import { BOOK_SHELF_PATH } from "../../constants"
import { PageContainer } from "../components/PageContainer"
import { ProseWordmark } from "../components/ProseWordmark"
import { links } from "../links"

const NAVIGATION_LINKS = [
  { label: "Features", href: links.features },
  { label: "Docs", href: links.docs },
  { label: "Demo", href: BOOK_SHELF_PATH },
  { label: "GitHub", href: links.github },
]

const HeaderLink = (props: LinkProps) => (
  <Link
    display="inline-flex"
    alignItems="center"
    h="11"
    px="3"
    color="fg"
    fontSize="15px"
    fontWeight="medium"
    _hover={{ color: "brand.fg", textDecoration: "none" }}
    {...props}
  />
)

/**
 * On a phone, the links do not fit beside Get started: a menu button shows
 * them in a drawer.
 */
export const Header = () => {
  const [isPhoneMenuOpen, setIsPhoneMenuOpen] = useState(false)

  return (
    <Box as="header" position="relative" zIndex="1">
      <PageContainer
        display="flex"
        alignItems="center"
        gap={{ base: "3", md: "6" }}
        py="4"
      >
        <Link
          href="/"
          aria-label="prose home"
          flexShrink="0"
          minH="11"
          color="fg"
          fontSize="2xl"
          _hover={{ textDecoration: "none" }}
        >
          <ProseWordmark />
        </Link>
        <Flex
          as="nav"
          aria-label="Main"
          flex="1"
          justify="flex-end"
          align="center"
          gap="1"
        >
          {NAVIGATION_LINKS.map(({ label, href }) => (
            <HeaderLink key={label} href={href} hideBelow="md">
              {label}
            </HeaderLink>
          ))}
          <Button
            asChild
            ms={{ base: "0", md: "2" }}
            h="11"
            px={{ base: "14px", sm: "18px" }}
            rounded="10px"
            bg="ink"
            color="paper"
            fontSize="15px"
            fontWeight="semibold"
            _hover={{ bg: "black" }}
          >
            <a href={links.gettingStarted}>Get started</a>
          </Button>
          <Drawer.Root
            open={isPhoneMenuOpen}
            onOpenChange={({ open }) => setIsPhoneMenuOpen(open)}
            placement="end"
            size="xs"
          >
            <Drawer.Trigger asChild>
              <IconButton
                hideFrom="md"
                aria-label="Menu"
                variant="ghost"
                size="lg"
                color="fg"
              >
                <LuMenu />
              </IconButton>
            </Drawer.Trigger>
            <Portal>
              <Drawer.Backdrop />
              <Drawer.Positioner>
                <Drawer.Content aria-label="Menu" bg="paper">
                  <Drawer.Header
                    display="flex"
                    alignItems="center"
                    minH="19"
                    py="4"
                    color="fg"
                    fontSize="2xl"
                  >
                    <ProseWordmark />
                  </Drawer.Header>
                  <Drawer.Body pt="2">
                    <Stack as="nav" aria-label="Menu" gap="0">
                      {NAVIGATION_LINKS.map(({ label, href }) => (
                        <HeaderLink
                          key={label}
                          href={href}
                          px="0"
                          fontSize="17px"
                          onClick={() => setIsPhoneMenuOpen(false)}
                        >
                          {label}
                        </HeaderLink>
                      ))}
                    </Stack>
                  </Drawer.Body>
                  <Drawer.CloseTrigger asChild top="4" insetEnd="4">
                    <CloseButton
                      size="lg"
                      color="fg"
                      aria-label="Close the menu"
                    />
                  </Drawer.CloseTrigger>
                </Drawer.Content>
              </Drawer.Positioner>
            </Portal>
          </Drawer.Root>
        </Flex>
      </PageContainer>
    </Box>
  )
}
