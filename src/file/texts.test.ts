import { describe, expect, it } from 'bun:test'
import { DUPLICATE_ID_TEXT } from './texts'

describe('DUPLICATE_ID_TEXT — текст повтора id', () => {
  it('экспортируется из @/file с прежней формулировкой на двух языках', () => {
    expect(DUPLICATE_ID_TEXT).toEqual({
      ru: 'Два файла претендуют на одну задачу: id повторяется в двух файлах',
      en: 'Two files claim the same task: the id repeats across two files',
    })
  })
})
