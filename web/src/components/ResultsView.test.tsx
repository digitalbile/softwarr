import { MantineProvider } from '@mantine/core'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { setWideScreen } from '../test/screen'
import { theme } from '../theme'
import { type Column, ResultsView } from './ResultsView'

interface Item {
  id: number
  name: string
  size: number
}

const items: Item[] = [
  { id: 1, name: 'Bravo', size: 30 },
  { id: 2, name: 'Alpha', size: 10 },
  { id: 3, name: 'Charlie', size: 20 },
]

const columns: Column<Item>[] = [
  { key: 'name', label: 'Name', sort: (i) => i.name.toLowerCase(), textSort: true, render: (i) => i.name },
  { key: 'size', label: 'Size', sort: (i) => i.size, render: (i) => `${i.size} MB` },
  { key: 'act', label: '', render: () => <button type="button">Act</button> },
]

function view(over: { onOpen?: (i: Item) => void; forceList?: boolean; items?: Item[] } = {}) {
  return (
    <MantineProvider theme={theme}>
      <ResultsView
        items={over.items ?? items}
        itemKey={(i) => String(i.id)}
        columns={columns}
        card={(i) => (
          <div>
            <span>{i.name}</span>
            <button type="button">Act</button>
          </div>
        )}
        defaultSort={{ key: 'name', dir: 1 }}
        onOpen={over.onOpen}
        storageKey="test"
        forceList={over.forceList}
        empty={<p>Nothing here.</p>}
      />
    </MantineProvider>
  )
}

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

const names = () => screen.getAllByText(/^(Alpha|Bravo|Charlie)$/).map((e) => e.textContent)

test('narrow screens show cards and no view toggle', () => {
  render(view())
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(screen.getAllByRole('article')).toHaveLength(3)
  expect(screen.queryByRole('radio', { name: 'List view' })).not.toBeInTheDocument()
})

test('wide screens default to a list and remember the card choice', async () => {
  setWideScreen(true)
  const { unmount } = render(view())
  expect(await screen.findByRole('table')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('radio', { name: 'Card view' }))
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(localStorage.getItem('softwarr.view.test')).toBe('cards')
  unmount()
  render(view())
  expect(await screen.findAllByRole('article')).toHaveLength(3)
})

test('forceList shows a list without a toggle on any width', () => {
  render(view({ forceList: true }))
  expect(screen.getByRole('table')).toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: 'Card view' })).not.toBeInTheDocument()
})

test('sorting is shared between list and cards', async () => {
  setWideScreen(true)
  const u = userEvent.setup()
  render(view())
  await screen.findByRole('table')
  expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie'])
  await u.click(screen.getByRole('button', { name: 'Name' }))
  expect(names()).toEqual(['Charlie', 'Bravo', 'Alpha'])

  await u.click(screen.getByRole('radio', { name: 'Card view' }))
  expect(names()).toEqual(['Charlie', 'Bravo', 'Alpha'])

  await u.click(screen.getByRole('combobox', { name: 'Sort by' }))
  await u.click(await screen.findByText('Size', {}, { timeout: 2000 }))
  // Numbers sort largest first.
  expect(names()).toEqual(['Bravo', 'Charlie', 'Alpha'])
  await u.click(screen.getByRole('button', { name: 'Sort ascending' }))
  expect(names()).toEqual(['Alpha', 'Charlie', 'Bravo'])
})

test("clicking a row or card opens it, but its buttons don't", async () => {
  setWideScreen(true)
  const onOpen = vi.fn()
  const u = userEvent.setup()
  render(view({ onOpen }))
  await screen.findByRole('table')
  await u.click(screen.getByText('20 MB'))
  expect(onOpen).toHaveBeenLastCalledWith(items[2])
  await u.click(within(screen.getByText('Alpha').closest('tr')!).getByRole('button', { name: 'Act' }))
  expect(onOpen).toHaveBeenCalledTimes(1)

  await u.click(screen.getByRole('radio', { name: 'Card view' }))
  await u.click(screen.getByText('Bravo'))
  expect(onOpen).toHaveBeenLastCalledWith(items[0])
  await u.click(within(screen.getByText('Alpha').closest('article')!).getByRole('button'))
  expect(onOpen).toHaveBeenCalledTimes(2)
})

test('storage errors fall back to the list', async () => {
  setWideScreen(true)
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  render(view())
  expect(await screen.findByRole('table')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('radio', { name: 'Card view' }))
  expect(screen.getAllByRole('article')).toHaveLength(3)
})

test('empty items render the empty node', () => {
  render(view({ items: [] }))
  expect(screen.getByText('Nothing here.')).toBeInTheDocument()
})

test('selecting text in a row does not open it', async () => {
  setWideScreen(true)
  const onOpen = vi.fn()
  render(view({ onOpen }))
  await screen.findByRole('table')
  vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'Bravo' } as Selection)
  await userEvent.click(screen.getByText('30 MB'))
  expect(onOpen).not.toHaveBeenCalled()
})
