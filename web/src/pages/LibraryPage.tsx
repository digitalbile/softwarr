import { Alert, Anchor, Button, Group, Loader, Stack, Text, TextInput, Title } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, urlBase } from '../api/client'
import type { LibraryItem } from '../api/types'
import { type Column, ResultsView } from '../components/ResultsView'
import { formatAge, formatBytes } from '../format'

function TitleCell({ it }: { it: LibraryItem }) {
  return (
    <>
      <Anchor size="sm" component={Link} to={`/library/${it.id}`}>
        {it.title}
      </Anchor>
      {it.releaseName !== it.title && (
        <Text size="xs" c="dimmed">
          {it.releaseName}
        </Text>
      )}
    </>
  )
}

function DownloadButton({ it }: { it: LibraryItem }) {
  return (
    <Button
      component="a"
      href={`${urlBase}/api/v1/library/${it.id}/download`}
      download
      size="compact-xs"
      variant="light"
    >
      Download
    </Button>
  )
}

const columns: Column<LibraryItem>[] = [
  {
    key: 'title',
    label: 'Title',
    textSort: true,
    sort: (it) => it.title.toLowerCase(),
    render: (it) => <TitleCell it={it} />,
    wrapAnywhere: true,
  },
  {
    key: 'totalSize',
    label: 'Size',
    sort: (it) => it.totalSize,
    render: (it) => formatBytes(it.totalSize),
    nowrap: true,
  },
  {
    key: 'importedAt',
    label: 'Added',
    sort: (it) => Date.parse(it.importedAt) || 0,
    render: (it) => `${formatAge(it.importedAt)} ago`,
    nowrap: true,
  },
  {
    key: 'requester',
    label: 'Requested by',
    textSort: true,
    sort: (it) => it.requester.toLowerCase(),
    render: (it) => it.requester,
  },
  { key: 'download', label: '', render: (it) => <DownloadButton it={it} /> },
]

function card(it: LibraryItem) {
  return (
    <Stack gap={6}>
      <div>
        <TitleCell it={it} />
      </div>
      <Text size="xs" c="dimmed">
        {formatBytes(it.totalSize)} · added {formatAge(it.importedAt)} ago
      </Text>
      <Group justify="space-between" gap="xs">
        <Text size="xs">{it.requester && `Requested by ${it.requester}`}</Text>
        <DownloadButton it={it} />
      </Group>
    </Stack>
  )
}

export function LibraryPage() {
  const navigate = useNavigate()
  const [filter, setFilter] = useState('')
  const [debounced] = useDebouncedValue(filter.trim(), 300)

  const list = useQuery({
    queryKey: ['library', debounced],
    queryFn: () => api<LibraryItem[]>(`/library?q=${encodeURIComponent(debounced)}`),
    placeholderData: (prev) => prev,
  })

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Title order={3}>Library</Title>
        <TextInput
          size="xs"
          placeholder="Filter library"
          aria-label="Filter library"
          value={filter}
          onChange={(e) => setFilter(e.currentTarget.value)}
          w={260}
        />
      </Group>
      {list.error && <Alert color="red">{list.error.message}</Alert>}
      {list.isLoading && <Loader size="sm" />}
      {list.data && (
        <ResultsView
          items={list.data}
          itemKey={(it) => String(it.id)}
          columns={columns}
          card={card}
          defaultSort={{ key: 'importedAt', dir: -1 }}
          onOpen={(it) => navigate(`/library/${it.id}`)}
          storageKey="library"
          empty={
            <Text c="dimmed">{debounced ? 'Nothing in the library matches that.' : 'Nothing in the library yet.'}</Text>
          }
        />
      )}
    </Stack>
  )
}
