import { describe, expect, it } from 'bun:test'
import { isApplePlatform } from './platform'

describe('isApplePlatform', () => {
  it('платформы Apple распознаются по platform и userAgent', () => {
    expect(isApplePlatform('MacIntel', 'Mozilla/5.0')).toBe(true)
    expect(isApplePlatform('Mac', '')).toBe(true)
    expect(isApplePlatform('iPhone', '')).toBe(true)
    expect(isApplePlatform('iPad', '')).toBe(true)
    expect(isApplePlatform('iPod', '')).toBe(true)
    expect(isApplePlatform('', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(true)
    expect(isApplePlatform('', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe(true)
  })

  it('на остальных платформах Apple нет', () => {
    expect(isApplePlatform('Win32', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false)
    expect(isApplePlatform('Linux x86_64', 'Mozilla/5.0 (X11; Linux x86_64)')).toBe(false)
    expect(isApplePlatform('', '')).toBe(false)
  })
})
