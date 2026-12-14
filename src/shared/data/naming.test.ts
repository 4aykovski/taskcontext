import { describe, expect, it } from 'bun:test'
import { sanitizeFileName, uniqueFileName } from './naming'

describe('Имя файла задачи', () => {
  it('запретные в Obsidian символы заменяются прочерком', () => {
    expect(sanitizeFileName('A/B\\C:D*E?F"G<H>I|J', 'резерв')).toBe('A-B-C-D-E-F-G-H-I-J')
  })

  it('переводы строк и табуляции тоже заменяются', () => {
    expect(sanitizeFileName('одна\nдве\tтри', 'резерв')).toBe('одна-две-три')
  })

  it('точки и пробелы в конце имени обрезаются — как требует Windows', () => {
    expect(sanitizeFileName('Задача...  ', 'резерв')).toBe('Задача')
    expect(sanitizeFileName('План 1.', 'резерв')).toBe('План 1')
  })

  it('пустое после замены имя заменяется резервом (id задачи)', () => {
    expect(sanitizeFileName('. .. ', '01JHF3K5ZQ8WV0N7M2X4C9B6RD')).toBe('01JHF3K5ZQ8WV0N7M2X4C9B6RD')
  })

  it('свободное имя достаётся как есть', () => {
    expect(sanitizeFileName('Дизайн сводки', 'резерв')).toBe('Дизайн сводки')
  })
})

describe('Уникальное имя файла', () => {
  it('свободное имя дополняется расширением', () => {
    expect(uniqueFileName('Задача', new Set())).toBe('Задача.md')
  })

  it('занятое имя получает суффикс « 2», затем « 3»', () => {
    const taken = new Set(['Задача.md'])
    expect(uniqueFileName('Задача', taken)).toBe('Задача 2.md')
    expect(uniqueFileName('Задача', new Set(['Задача.md', 'Задача 2.md']))).toBe('Задача 3.md')
  })

  it('занятое имя сравнивается без учёта регистра', () => {
    expect(uniqueFileName('задача', new Set(['ЗАДАЧА.md']))).toBe('задача 2.md')
  })

  it('суффикс проверяется против файлов с любым регистром', () => {
    const taken = new Set(['задача.md', 'ЗАДАЧА 2.MD'])
    expect(uniqueFileName('Задача', taken)).toBe('Задача 3.md')
  })

  it('другие файлы папки с тем же стемом, но другим расширением, не мешают', () => {
    expect(uniqueFileName('Задача', new Set(['Задача.png', 'Задача 2.png']))).toBe('Задача.md')
  })
})
