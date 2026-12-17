import {
  Box,
  Button,
  Collapsible,
  Flex,
  IconButton,
  Link,
  type LinkProps,
  Stack,
} from "@chakra-ui/react"
import { useState } from "react"
import { LuMenu, LuX } from "react-icons/lu"
import { DEMO_BASE_PATH } from "../../constants"
import { PageContainer } from "../components/PageContainer"
import { ProseWordmark } from "../components/ProseWordmark"
import { links } from "../links"

const NAVIGATION_LINKS = [
  { label: "Features", href: links.features },
  { label: "Docs", href: links.docs },
  { label: "Demo", href: DEMO_BASE_PATH },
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
 * them in a panel below the bar.
 */
export const Header = () => {
  const [isPhoneMenuOpen, setIsPhoneMenuOpen] = useState(false)

  return (
    <Box as="header" position="relative" zIndex="1">
      <Collapsible.Root
        open={isPhoneMenuOpen}
        onOpenChange={({ open }) => setIsPhoneMenuOpen(open)}
      >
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
            <Collapsible.Trigger asChild>
              <IconButton
                hideFrom="md"
                aria-label="Menu"
                variant="ghost"
                size="lg"
                color="fg"
                _expanded={{ bg: "transparent" }}
              >
                {isPhoneMenuOpen ? <LuX /> : <LuMenu />}
              </IconButton>
            </Collapsible.Trigger>
          </Flex>
        </PageContainer>
        <Collapsible.Content hideFrom="md">
          <PageContainer pb="4">
            <Stack
              as="nav"
              aria-label="Menu"
              gap="0"
              borderTopWidth="1px"
              borderColor="border.muted"
              pt="2"
            >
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
          </PageContainer>
        </Collapsible.Content>
      </Collapsible.Root>
    </Box>
  )
}
