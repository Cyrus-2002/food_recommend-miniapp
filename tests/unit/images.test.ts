import { beforeEach, describe, expect, it, vi } from 'vitest'

const { dishImageUrlStub } = vi.hoisted(() => ({
  dishImageUrlStub: { 'r001': 'https://cdn.example/dish-images/r001.jpg' } as Record<string, string>,
}))

vi.mock('../../src/data/dishImages', () => ({
  dishImageUrl: dishImageUrlStub,
}))

import { dishImageFor } from '../../src/utils/images'

describe('菜品图取图', () => {
  beforeEach(() => {
    dishImageUrlStub['r001'] = 'https://cdn.example/dish-images/r001.jpg'
    delete dishImageUrlStub.r002
  })

  it('专属图存在时优先使用', () => {
    expect(dishImageFor({ id: 'r001', image: 'egg' })).toBe('https://cdn.example/dish-images/r001.jpg')
  })

  it('专属图缺失时回退烹饪方式分类图', () => {
    const fallback = dishImageFor({ id: 'r002', image: 'stirfry' })
    expect(fallback).toBeTruthy()
    expect(fallback).not.toContain('https://')
  })

  it('专属图 URL 为空字符串时同样回退', () => {
    dishImageUrlStub['r002'] = ''
    expect(dishImageFor({ id: 'r002', image: 'stirfry' })).not.toBe('')
  })
})
