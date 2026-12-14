import { afterEach, describe, expect, it } from 'bun:test'
import { getSafeStorage } from './safe-storage'

/** Сохранённый дескриптор localStorage, чтобы вернуть его после теста. */
let original: PropertyDescriptor | undefined

/** Подменяет localStorage на глобале: фейковым хранилищем или бросающим геттером. */
function setLocalStorage(descriptor: PropertyDescriptor): void {
  original ??= Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', descriptor)
}

afterEach(() => {
  if (original !== undefined) {
    Object.defineProperty(globalThis, 'localStorage', original)
    original = undefined
  }
  else {
    // В окружении без localStorage просто снимаем подмену.
    delete (globalThis as Record<string, unknown>).localStorage
  }
})

describe('getSafeStorage', () => {
  it('возвращает доступное хранилище как есть', () => {
    const storage = {
      getItem: (): string | null => null,
      setItem: (): void => {},
    } as unknown as Storage
    setLocalStorage({ configurable: true, value: storage })

    expect(getSafeStorage()).toBe(storage)
  })

  it('не бросает, когда обращение к хранилищу запрещено (SecurityError)', () => {
    setLocalStorage({
      configurable: true,
      get() {
        throw new Error('SecurityError')
      },
    })

    expect(() => getSafeStorage()).not.toThrow()
    expect(getSafeStorage()).toBeNull()
  })

  it('без localStorage возвращает null', () => {
    delete (globalThis as Record<string, unknown>).localStorage

    expect(getSafeStorage()).toBeNull()
  })
})
