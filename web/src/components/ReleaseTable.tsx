import { Button, Group, Stack, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react'
import { Link } from 'react-router'
import type { SearchResult } from '../api/types'
import { formatAge, formatBytes, formatCategories, shortCategories } from '../format'
import { type Column, ResultsView } from './ResultsView'
import { StatusBadge } from './StatusBadge'

function Categories({ ids }: { ids: number[] }) {
  const short = shortCategories(ids)
  const full = formatCategories(ids)
  if (short === full) return short
  return (
    <Tooltip label={full} multiline maw={320}>
      <span>{short}</span>
    </Tooltip>
  )
}

function Seeders({ r }: { r: SearchResult }) {
  if (r.seeders != null) return r.seeders
  if (r.grabs != null)
    return (
      <Tooltip label="Grabs">
        <span>{r.grabs}</span>
      </Tooltip>
    )
  return null
}

interface StatusProps {
  result: SearchResult
  onSelect(result: SearchResult): void
  // Whether the result gets the action button. Defaults to requestable ones.
  selectable?(result: SearchResult): boolean
  actionLabel?: string
}

// ReleaseStatus is the action button for a result, or its status badge.
export function ReleaseStatus({
  result: r,
  onSelect,
  selectable = (r) => r.status === 'requestable',
  actionLabel = 'Request',
}: StatusProps) {
  if (selectable(r))
    return (
      <Button size="compact-xs" onClick={() => onSelect(r)} aria-label={`${actionLabel} ${r.title}`}>
        {actionLabel}
      </Button>
    )
  if (r.status === 'available' && r.libraryItemId != null)
    return (
      <Link to={`/library/${r.libraryItemId}`} style={{ textDecoration: 'none' }}>
        <StatusBadge status="available" style={{ cursor: 'pointer' }} />
      </Link>
    )
  return <StatusBadge status={r.status} />
}

interface Props {
  results: SearchResult[]
  onSelect(result: SearchResult): void
  selectable?(result: SearchResult): boolean
  actionLabel?: string
  // Opens a result's details when its row or card is clicked.
  onOpen?(result: SearchResult): void
  forceList?: boolean
}

export function ReleaseTable({ results, onSelect, selectable, actionLabel, onOpen, forceList }: Props) {
  const status = (r: SearchResult) => (
    <ReleaseStatus result={r} onSelect={onSelect} selectable={selectable} actionLabel={actionLabel} />
  )
  // A button, so the details can be opened from the keyboard.
  const title = (r: SearchResult) =>
    onOpen ? (
      <UnstyledButton fz="inherit" ta="left" onClick={() => onOpen(r)}>
        {r.title}
      </UnstyledButton>
    ) : (
      r.title
    )

  const columns: Column<SearchResult>[] = [
    {
      key: 'title',
      label: 'Title',
      textSort: true,
      sort: (r) => r.title.toLowerCase(),
      render: title,
      wrapAnywhere: true,
    },
    {
      key: 'category',
      label: 'Category',
      textSort: true,
      sort: (r) => shortCategories(r.categories).toLowerCase(),
      render: (r) => <Categories ids={r.categories} />,
      nowrap: true,
    },
    { key: 'size', label: 'Size', sort: (r) => r.size, render: (r) => formatBytes(r.size), nowrap: true },
    {
      key: 'age',
      label: 'Age',
      sort: (r) => Date.parse(r.publishDate) || 0,
      render: (r) => formatAge(r.publishDate),
      nowrap: true,
    },
    // Only admins get the indexer.
    ...(results.some((r) => r.indexer)
      ? [
          {
            key: 'indexer',
            label: 'Indexer',
            textSort: true,
            sort: (r: SearchResult) => (r.indexer ?? '').toLowerCase(),
            render: (r: SearchResult) => r.indexer,
            nowrap: true,
          },
        ]
      : []),
    {
      key: 'seeders',
      label: <IconArrowUp size={16} />,
      tooltip: 'Seeders',
      // Usenet results have grabs in place of seeders.
      sort: (r) => r.seeders ?? r.grabs ?? -1,
      render: (r) => <Seeders r={r} />,
    },
    {
      key: 'leechers',
      label: <IconArrowDown size={16} />,
      tooltip: 'Leechers',
      sort: (r) => r.leechers ?? -1,
      render: (r) => r.leechers,
    },
    { key: 'status', label: 'Status', render: status, nowrap: true },
  ]

  const card = (r: SearchResult) => (
    <Stack gap={6}>
      <Text fw={500} size="sm">
        {title(r)}
      </Text>
      <Text size="xs" c="dimmed">
        {[formatBytes(r.size), formatAge(r.publishDate), r.indexer].filter(Boolean).join(' · ')}
      </Text>
      <Group justify="space-between" gap="xs" wrap="nowrap">
        <Group gap="sm" wrap="nowrap">
          <Group gap={2} wrap="nowrap" aria-label="Seeders">
            <IconArrowUp size={14} />
            <Text size="xs">
              <Seeders r={r} />
            </Text>
          </Group>
          {r.leechers != null && (
            <Group gap={2} wrap="nowrap" aria-label="Leechers">
              <IconArrowDown size={14} />
              <Text size="xs">{r.leechers}</Text>
            </Group>
          )}
          <Text size="xs" c="dimmed">
            <Categories ids={r.categories} />
          </Text>
        </Group>
        {status(r)}
      </Group>
    </Stack>
  )

  return (
    <ResultsView
      items={results}
      // The same release can come from more than one indexer, so key can
      // repeat; every result has its own token.
      itemKey={(r) => r.token}
      columns={columns}
      card={card}
      // Newest first.
      defaultSort={{ key: 'age', dir: -1 }}
      onOpen={onOpen}
      storageKey="search"
      forceList={forceList}
      empty={<Text c="dimmed">No results.</Text>}
    />
  )
}
