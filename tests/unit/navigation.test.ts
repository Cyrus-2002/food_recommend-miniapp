import { beforeEach, describe, expect, it, vi } from 'vitest'
import { INDEX_PAGE, goBackSafely } from '../../src/utils/navigation'

const { taro } = vi.hoisted(() => ({
  taro: {
    getCurrentPages: vi.fn(),
    navigateBack: vi.fn(),
    switchTab: vi.fn(),
  },
}))

vi.mock('@tarojs/taro', () => ({
  default: taro,
}))

describe('goBackSafely', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    taro.navigateBack.mockResolvedValue({})
    taro.switchTab.mockResolvedValue({})
  })

  it('页面栈大于 1 时回退上一页', async () => {
    taro.getCurrentPages.mockReturnValue([{}, {}])

    await goBackSafely()

    expect(taro.navigateBack).toHaveBeenCalledWith({ delta: 1 })
    expect(taro.switchTab).not.toHaveBeenCalled()
  })

  it('页面栈为 1 时切回首页', async () => {
    taro.getCurrentPages.mockReturnValue([{}])

    await goBackSafely()

    expect(taro.switchTab).toHaveBeenCalledWith({ url: INDEX_PAGE })
    expect(taro.navigateBack).not.toHaveBeenCalled()
  })

  it('navigateBack 失败时兜底切回首页', async () => {
    taro.getCurrentPages.mockReturnValue([{}, {}])
    taro.navigateBack.mockRejectedValue(new Error('fail'))

    await goBackSafely()

    expect(taro.switchTab).toHaveBeenCalledWith({ url: INDEX_PAGE })
  })
})
