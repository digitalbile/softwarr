import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { isWideScreen, setWideScreen } from './screen'

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: isWideScreen() && query.includes('min-width'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock

// jsdom lacks it, and Mantine's comboboxes scroll the selected option into view.
Element.prototype.scrollIntoView = () => {}

afterEach(() => setWideScreen(false))
