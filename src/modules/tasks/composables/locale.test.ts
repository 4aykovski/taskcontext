import { describe, expect, it, mock } from 'bun:test'

/**
 * Активная локаль подменённого Obsidian: тест перезакладывает её на каждую
 * проверку. У пакета `obsidian` в bun только типы — модуль подменяется
 * целиком, как в `src/main.test.ts`.
 */
let activeLocale = 'ru'

mock.module('obsidian', () => ({
  moment: Object.assign(() => activeLocale, { locale: () => activeLocale }),
}))

// Динамический импорт после подмены: locale.ts статически импортирует obsidian.
const { interfaceLocale } = await import('./locale')

describe('interfaceLocale — язык интерфейса по локали Obsidian (ADR 0008)', () => {
  it('русская оболочка — русский', () => {
    activeLocale = 'ru'
    expect(interfaceLocale()).toBe('ru')
  })

  it('английская, прочие языки и пустая — английский: второй язык модели', () => {
    for (const locale of ['en', 'de', '']) {
      activeLocale = locale
      expect(interfaceLocale()).toBe('en')
    }
  })
})
