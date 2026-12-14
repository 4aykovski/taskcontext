import { describe, expect, it } from 'bun:test'
import { linkDomain } from './url'

describe('linkDomain', () => {
  it('возвращает домен без префикса www.', () => {
    expect(linkDomain('https://www.example.com/path')).toBe('example.com')
  })

  it('сохраняет поддомены и отбрасывает путь', () => {
    expect(linkDomain('http://docs.example.org/a/b?c=d#e')).toBe('docs.example.org')
  })

  it('возвращает невалидный адрес как есть', () => {
    expect(linkDomain('example.com')).toBe('example.com')
    expect(linkDomain('')).toBe('')
  })
})
