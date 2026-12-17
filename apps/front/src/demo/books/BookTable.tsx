import { Badge, HStack, Link, Table } from "@chakra-ui/react"
import { Link as RouterLink } from "react-router"
import type { TestBenchBook } from "./testBenchBooks"

export const BookTable = ({
  items,
  title,
}: {
  title: string
  items: TestBenchBook[]
}) => (
  <Table.ScrollArea borderWidth="1px" borderColor="border" borderRadius="l3">
    <Table.Root size="sm" interactive>
      <Table.Header>
        <Table.Row bg="bg.subtle">
          <Table.ColumnHeader>{title}</Table.ColumnHeader>
          <Table.ColumnHeader textAlign="end">Codes</Table.ColumnHeader>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {items.map(({ name, link, codes }) => (
          <Table.Row key={link}>
            <Table.Cell>
              <Link asChild colorPalette="gray" fontWeight="medium">
                <RouterLink to={link}>{name}</RouterLink>
              </Link>
            </Table.Cell>
            <Table.Cell>
              <HStack gap={1} justifyContent="flex-end">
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
