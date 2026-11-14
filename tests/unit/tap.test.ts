import { afterEach, describe, expect, it, vi } from 'vitest'
import { allowTap, releaseTap } from '../../src/utils/tap'

describe('allowTap', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('同一 key 在间隔内只允许一次', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))

    expect(allowTap('unit-test-tap', 500)).toBe(true)
    expect(allowTap('unit-test-tap', 500)).toBe(false)

    vi.advanceTimersByTime(500)
    expect(allowTap('unit-test-tap', 500)).toBe(true)
  })

  it('不同 key 互不影响', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))

    expect(allowTap('unit-test-a', 500)).toBe(true)
    expect(allowTap('unit-test-b', 500)).toBe(true)
  })

  it('releaseTap 后同一 key 可立即重试', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))

    expect(allowTap('unit-test-release', 500)).toBe(true)
    expect(allowTap('unit-test-release', 500)).toBe(false)

    releaseTap('unit-test-release')
    expect(allowTap('unit-test-release', 500)).toBe(true)
  })
})
