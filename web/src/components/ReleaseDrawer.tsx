import { Button, Drawer, Group, Stack, Table, useMantineTheme } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { IconExternalLink } from '@tabler/icons-react'
import { type ReactNode, useState } from 'react'
import type { SearchResult } from '../api/types'
import { formatAge, formatBytes, formatCategories } from '../format'
import { ReleaseStatus } from './ReleaseTable'

interface Props {
  result: SearchResult | null
  onClose(): void
  onRequest(result: SearchResult): void
}

// ReleaseDrawer shows everything a search result carries.
export function ReleaseDrawer({ result, onClose, onRequest }: Props) {
  const theme = useMantineTheme()
  const wide = useMediaQuery(`(min-width: ${theme.breakpoints.sm})`, false, { getInitialValueInEffect: false })
  // Keep showing the last release while the drawer slides shut.
  const [shown, setShown] = useState(result)
  if (result !== null && result !== shown) setShown(result)
  return (
    <Drawer
      opened={result !== null}
      onClose={onClose}
      position="right"
      size={wide ? 'md' : '100%'}
      title={shown?.title}
      closeButtonProps={{ 'aria-label': 'Close' }}
      styles={{ title: { overflowWrap: 'anywhere', fontWeight: 600 } }}
    >
      {shown && <Details result={shown} onRequest={onRequest} />}
    </Drawer>
  )
}

function Details({ result: r, onRequest }: { result: SearchResult; onRequest(r: SearchResult): void }) {
  const rows: [string, ReactNode][] = [
    ['Indexer', r.indexer],
    ['Protocol', r.protocol],
    ['Size', formatBytes(r.size)],
    ['Published', r.publishDate && `${new Date(r.publishDate).toLocaleString()} (${formatAge(r.publishDate)} ago)`],
    ['Seeders', r.seeders],
    ['Leechers', r.leechers],
    ['Grabs', r.grabs],
    ['Files', r.fileCount],
    ['Categories', r.categories.length > 0 && formatCategories(r.categories)],
    ['Flags', r.indexerFlags?.join(', ')],
    ['Info hash', r.infoHash],
  ]
  return (
    <Stack gap="md">
      <Table fz="sm" verticalSpacing={4}>
        <Table.Tbody>
          {rows
            .filter(([, v]) => v != null && v !== '' && v !== false)
            .map(([label, v]) => (
              <Table.Tr key={label}>
                <Table.Th scope="row" w={110}>
                  {label}
                </Table.Th>
                <Table.Td style={{ overflowWrap: 'anywhere' }}>{v}</Table.Td>
              </Table.Tr>
            ))}
        </Table.Tbody>
      </Table>
      <Group gap="sm">
        <ReleaseStatus result={r} onSelect={onRequest} />
        {r.infoUrl && (
          <Button
            component="a"
            href={r.infoUrl}
            target="_blank"
            rel="noopener noreferrer"
            size="compact-xs"
            variant="default"
            rightSection={<IconExternalLink size={14} />}
          >
            Open on tracker
          </Button>
        )}
      </Group>
    </Stack>
  )
}
