// The matchMedia mock in setup.ts reports a narrow screen unless a test asks
// for a wide one. setup.ts resets it after each test.
let wide = false

export function setWideScreen(v: boolean) {
  wide = v
}

export function isWideScreen() {
  return wide
}
