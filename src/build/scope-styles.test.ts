import { describe, expect, it } from 'bun:test'
import { ROOT_CLASS } from '../root'
import { scopeStylesCss } from './scope-styles'

describe('scopeStylesCss', () => {
  it('переписывает :root/:host с var() в объявлениях и выбрасывает слой properties — кейс из спайка #3', () => {
    const css = ':root,:host{--x:var(--y)}@layer properties{*{--tw-x:initial}}'
    const result = scopeStylesCss(css)
    expect(result).toBe(`.taskcontext{--x:var(--y)}`)
    expect(result).not.toContain('properties')
  })

  it('переписывает одиночные :root и :host', () => {
    expect(scopeStylesCss(':root{--a:1}')).toBe(`.${ROOT_CLASS}{--a:1}`)
    expect(scopeStylesCss(':host{--a:1}')).toBe(`.${ROOT_CLASS}{--a:1}`)
  })

  it('не трогает :root среди других селекторов', () => {
    const css = ':root,.other{--a:1}'
    expect(scopeStylesCss(css)).toBe(css)
  })

  it('баннер сборки перед правилом не мешает переписать :root/:host', () => {
    // Первое правило сборки — `/*! tailwindcss … */\n:root,:host{…}`;
    // пока комментарий попадал в прелюдию, оно оставалось на :root.
    const result = scopeStylesCss('/*! tailwindcss v4 | MIT */\n:root,:host{--a:1}.x{--b:2}')
    expect(result).toMatch(/^\/\*! tailwindcss v4 \| MIT \*\/\n?\.taskcontext\{--a:1\}\.x\{--b:2\}$/)
  })

  it('оставляет вложенные правила внутри @scope нетронутыми, включая :root', () => {
    const css = '@scope (.taskcontext){:root{--keep:var(--v)}.a{--b:2}}'
    const result = scopeStylesCss(css)
    expect(result).toContain(':root{--keep:var(--v)}')
    expect(result).toContain('.a{--b:2}')
    expect(result).not.toContain('}.taskcontext{')
  })

  it('сохраняет @keyframes и @property', () => {
    const css = '@property --tw-x{syntax:"*";inherits:false}@keyframes spin{to{transform:rotate(1turn)}}'
    const result = scopeStylesCss(css)
    expect(result).toContain('@property --tw-x{')
    expect(result).toContain('@keyframes spin{')
    expect(result).toContain('to{transform:rotate(1turn)}')
  })

  it('переписывает :root и во вложенных блоках вне @scope', () => {
    expect(scopeStylesCss('@media print{:root{--a:1}}')).toBe(`@media print{.${ROOT_CLASS}{--a:1}}`)
  })

  it('вывод минифицированный и стабильный: повторный вызов не меняет результат', () => {
    const css = ':root,:host{--x:var(--y)}@layer properties{*{--tw-x:initial}}@scope (.taskcontext){.a{--b:var(--c)}}'
    const first = scopeStylesCss(css)
    expect(first).not.toMatch(/\s/)
    expect(scopeStylesCss(first)).toBe(first)
  })
})
