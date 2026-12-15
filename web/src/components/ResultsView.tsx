import {
  ActionIcon,
  Card,
  Group,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Tooltip,
  UnstyledButton,
  useMantineTheme,
  VisuallyHidden,
} from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { IconLayoutGrid, IconList, IconSortAscending, IconSortDescending } from '@tabler/icons-react'
import { type MouseEvent, type ReactNode, useMemo, useState } from 'react'

export interface Column<T> {
  key: string
  label: ReactNode
  // Names an icon label for its tooltip, screen readers and the Sort by list.
  tooltip?: string
  sort?: (item: T) => string | number
  // Text sorts A to Z first; numbers sort largest first.
  textSort?: boolean
  render: (item: T) => ReactNode
  nowrap?: boolean
  // Release names often have no spaces, so let them break anywhere.
  wrapAnywhere?: boolean
}

interface Props<T> {
  items: T[]
  itemKey: (item: T) => string
  columns: Column<T>[]
  card: (item: T) => ReactNode
  defaultSort: Sort
  // Called when a row or card is clicked outside its buttons and links.
  onOpen?: (item: T) => void
  // Remembers the list or card choice under this name.
  storageKey?: string
  // Always a list, with no toggle, as inside a dialog.
  forceList?: boolean
  empty: ReactNode
}

type View = 'list' | 'cards'
interface Sort {
  key: string
  dir: 1 | -1
}

function readView(key?: string): View | null {
  if (!key) return null
  try {
    const v = localStorage.getItem(`softwarr.view.${key}`)
    return v === 'list' || v === 'cards' ? v : null
  } catch {
    return null
  }
}

function saveView(key: string | undefined, v: View) {
  if (!key) return
  try {
    localStorage.setItem(`softwarr.view.${key}`, v)
  } catch {
    // Storage is off; the choice lasts until the page closes.
  }
}

// Ignores clicks on the row's own buttons and links, so they keep their behavior.
function opener<T>(item: T, onOpen?: (item: T) => void) {
  if (!onOpen) return undefined
  return (e: MouseEvent) => {
    if ((e.target as Element).closest('a, button, input, [role="button"], [role="radio"]')) return
    // A drag to select text, say to copy a release name, ends in a click too.
    if (window.getSelection()?.toString()) return
    onOpen(item)
  }
}

const nowrap = { whiteSpace: 'nowrap' } as const

function Header<T>({ col, sort, onSort }: { col: Column<T>; sort: Sort; onSort(key: string): void }) {
  if (!col.sort) return <Table.Th>{col.label}</Table.Th>
  const active = sort.key === col.key
  const button = (
    <UnstyledButton fz="inherit" fw="inherit" onClick={() => onSort(col.key)} aria-label={col.tooltip}>
      <Group gap={2} wrap="nowrap">
        {col.label}
        {/* aria-sort on the header already says this. */}
        {active && <span aria-hidden>{sort.dir === 1 ? ' ▲' : ' ▼'}</span>}
      </Group>
    </UnstyledButton>
  )
  return (
    <Table.Th style={nowrap} aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      {col.tooltip ? <Tooltip label={col.tooltip}>{button}</Tooltip> : button}
    </Table.Th>
  )
}

export function ResultsView<T>({
  items,
  itemKey,
  columns,
  card,
  defaultSort,
  onOpen,
  storageKey,
  forceList,
  empty,
}: Props<T>) {
  const theme = useMantineTheme()
  const wide = useMediaQuery(`(min-width: ${theme.breakpoints.sm})`, false, { getInitialValueInEffect: false })
  const [chosen, setChosen] = useState<View>(() => readView(storageKey) ?? 'list')
  const view: View = forceList ? 'list' : wide ? chosen : 'cards'
  const [sort, setSort] = useState<Sort>(defaultSort)

  const sorted = useMemo(() => {
    const val = columns.find((c) => c.key === sort.key)?.sort
    if (!val) return items
    return [...items].sort((a, b) => {
      const x = val(a)
      const y = val(b)
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir
    })
  }, [items, columns, sort])

  const firstDir = (key: string): 1 | -1 => (columns.find((c) => c.key === key)?.textSort ? 1 : -1)
  const onSort = (key: string) =>
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: firstDir(key) }))

  if (items.length === 0) return empty

  const choose = (v: View) => {
    setChosen(v)
    saveView(storageKey, v)
  }

  const toggle = !forceList && wide && (
    <Group justify="flex-end">
      <SegmentedControl
        size="xs"
        value={view}
        onChange={(v) => choose(v as View)}
        data={[
          {
            value: 'list',
            label: (
              <>
                <IconList size={16} style={{ display: 'block' }} />
                <VisuallyHidden>List view</VisuallyHidden>
              </>
            ),
          },
          {
            value: 'cards',
            label: (
              <>
                <IconLayoutGrid size={16} style={{ display: 'block' }} />
                <VisuallyHidden>Card view</VisuallyHidden>
              </>
            ),
          },
        ]}
      />
    </Group>
  )

  if (view === 'list') {
    return (
      <Stack gap="xs">
        {toggle}
        <Table.ScrollContainer minWidth={720}>
          <Table highlightOnHover verticalSpacing={4} fz="sm">
            <Table.Thead>
              <Table.Tr>
                {columns.map((c) => (
                  <Header key={c.key} col={c} sort={sort} onSort={onSort} />
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {sorted.map((it) => (
                <Table.Tr
                  key={itemKey(it)}
                  onClick={opener(it, onOpen)}
                  style={onOpen ? { cursor: 'pointer' } : undefined}
                >
                  {columns.map((c) => (
                    <Table.Td
                      key={c.key}
                      style={c.wrapAnywhere ? { overflowWrap: 'anywhere' } : c.nowrap ? nowrap : undefined}
                    >
                      {c.render(it)}
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Stack>
    )
  }

  const sortable = columns.filter((c) => c.sort)
  return (
    <Stack gap="xs">
      <Group justify="space-between" align="flex-end" gap="xs">
        <Group gap="xs" align="flex-end">
          <Select
            size="xs"
            label="Sort by"
            w={160}
            allowDeselect={false}
            value={sort.key}
            onChange={(k) => k && setSort({ key: k, dir: firstDir(k) })}
            data={sortable.map((c) => ({
              value: c.key,
              label: typeof c.label === 'string' ? c.label : (c.tooltip ?? c.key),
            }))}
          />
          <ActionIcon
            variant="default"
            size="input-xs"
            onClick={() => setSort((s) => ({ ...s, dir: (s.dir * -1) as 1 | -1 }))}
            aria-label={sort.dir === 1 ? 'Sort descending' : 'Sort ascending'}
          >
            {sort.dir === 1 ? <IconSortAscending size={16} /> : <IconSortDescending size={16} />}
          </ActionIcon>
        </Group>
        {toggle}
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm">
        {sorted.map((it) => (
          <Card
            key={itemKey(it)}
            component="article"
            withBorder
            padding="sm"
            onClick={opener(it, onOpen)}
            style={{ cursor: onOpen ? 'pointer' : undefined, overflowWrap: 'anywhere' }}
          >
            {card(it)}
          </Card>
        ))}
      </SimpleGrid>
    </Stack>
  )
}
