import { isIOS, shouldShowInstallBanner } from './platform'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'

describe('isIOS', () => {
  it('detects an iPhone', () => expect(isIOS(IPHONE, 5)).toBe(true))
  it('detects iPadOS posing as Macintosh', () => expect(isIOS(MAC, 5)).toBe(true))
  it('rejects a desktop Mac', () => expect(isIOS(MAC, 0)).toBe(false))
})

describe('shouldShowInstallBanner', () => {
  it.each([
    [true, false, true],
    [true, true, false],
    [false, false, false],
    [false, true, false],
  ])('ios=%s standalone=%s -> %s', (ios, standalone, expected) => {
    expect(shouldShowInstallBanner(ios, standalone)).toBe(expected)
  })
})
