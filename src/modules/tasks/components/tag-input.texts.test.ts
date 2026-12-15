import { describe, expect, it } from 'bun:test'
import { removeTagAria, TEXTS } from './tag-input.texts'

describe('tag-input — подписи чип-инпута тегов', () => {
  it('кнопка удаления чипа: «Удалить тег {тег}» / “Delete tag {tag}”', () => {
    expect(removeTagAria('ui', 'ru')).toBe('Удалить тег ui')
    expect(removeTagAria('ui', 'en')).toBe('Delete tag ui')
  })

  it('таблица двуязычная: обе локали непустые', () => {
    for (const [key, text] of Object.entries(TEXTS)) {
      expect(text.ru.trim(), `${key}: ru`).not.toBe('')
      expect(text.en.trim(), `${key}: en`).not.toBe('')
    }
  })
})
