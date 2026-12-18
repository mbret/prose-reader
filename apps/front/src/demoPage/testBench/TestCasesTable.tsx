import { Badge, HStack, Link, Table } from "@chakra-ui/react"
import { TEST_CASES } from "./testCases"

/**
 * The test cases, each a link to the reader, with what it checks and its
 * codes. The table scrolls on its own on a narrow screen.
 */
export const TestCasesTable = () => (
  <Table.ScrollArea
    bg="bg"
    borderWidth="1px"
    borderColor="border"
    borderRadius="l3"
  >
    <Table.Root size="md" interactive>
      <Table.Header>
        <Table.Row bg="bg.subtle">
          <Table.ColumnHeader>Test case</Table.ColumnHeader>
          <Table.ColumnHeader>What it checks</Table.ColumnHeader>
          <Table.ColumnHeader textAlign="end">Codes</Table.ColumnHeader>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {TEST_CASES.map(({ name, checks, codes, href }) => (
          <Table.Row key={href}>
            <Table.Cell>
              <Link href={href} color="fg" fontWeight="medium">
                {name}
              </Link>
            </Table.Cell>
            <Table.Cell color="fg.muted" minW="14rem">
              {checks}
            </Table.Cell>
            <Table.Cell>
              <HStack gap="1" justifyContent="flex-end">
                {codes.map((code) => (
                  <Badge
                    key={code}
                    size="sm"
                    variant="surface"
                    colorPalette="gray"
                    fontFamily="mono"
                  >
                    {code}
                  </Badge>
                ))}
              </HStack>
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  </Table.ScrollArea>
)
