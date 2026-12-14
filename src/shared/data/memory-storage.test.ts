import { describe, expect, it } from 'bun:test'
import { createMemoryTaskStorage } from './memory-storage'

const SOURCE = [
  '---',
  'taskcontext: task',
  'id: 01ARZ3NDEKTSV4RRFFQ6G9W9Q0',
  'status: active',
  '---',
  '',
  '## Focus',
  '',
].join('\n')

describe('Хранилище в памяти', () => {
  it('пути нормализуются, как normalizePath в Obsidian', async () => {
    const storage = createMemoryTaskStorage()

    await storage.create('/Папка//Задача.md', SOURCE)

    expect(await storage.read('Папка/Задача.md')).toBe(SOURCE)
    expect(storage.listMarkdownFiles()).toEqual(['Папка/Задача.md'])
  })

  it('create на существующий путь — ошибка, как Vault.create', async () => {
    const storage = createMemoryTaskStorage({ files: { 'a.md': SOURCE } })

    expect(storage.create('a.md', SOURCE)).rejects.toThrow()
  })

  it('process — прочитал, изменил, записал одним вызовом', async () => {
    const storage = createMemoryTaskStorage({ files: { 'a.md': SOURCE } })

    const result = await storage.process('a.md', source => `${source}дополнение\n`)

    expect(result).toContain('дополнение')
    expect(await storage.read('a.md')).toContain('дополнение')
  })

  it('process на отсутствующем файле — ошибка, как Vault.process', async () => {
    const storage = createMemoryTaskStorage()

    expect(storage.process('нет.md', source => source)).rejects.toThrow()
  })

  it('исключение в функции записи отменяет запись', async () => {
    const storage = createMemoryTaskStorage({ files: { 'a.md': SOURCE } })

    const rejected = expect(storage.process('a.md', () => {
      throw new Error('домен отверг операцию')
    })).rejects.toThrow('домен отверг операцию')
    await rejected

    expect(await storage.read('a.md')).toBe(SOURCE)
  })

  it('rename переносит содержимое и присылает событие с новым и старым путём', async () => {
    const storage = createMemoryTaskStorage({ files: { 'Старое.md': SOURCE } })
    const renames: Array<[string, string]> = []
    storage.subscribe({
      renamed: (path, oldPath) => {
        renames.push([path, oldPath])
      },
    })

    await storage.rename('Старое.md', 'Новая папка/Новое.md')

    expect(await storage.read('Новая папка/Новое.md')).toBe(SOURCE)
    expect(await storage.read('Старое.md')).toBeNull()
    expect(renames).toEqual([['Новая папка/Новое.md', 'Старое.md']])
  })

  it('rename только регистром имени не теряет файл', async () => {
    const storage = createMemoryTaskStorage({ files: { 'Задача.md': SOURCE } })

    await storage.rename('Задача.md', 'задача.md')

    expect(await storage.read('задача.md')).toBe(SOURCE)
    expect(storage.listMarkdownFiles()).toEqual(['задача.md'])
  })

  it('внешние правки приходят событиями create/modify/delete', async () => {
    const storage = createMemoryTaskStorage()
    const events: string[] = []
    storage.subscribe({
      created: (path) => {
        events.push(`created:${path}`)
      },
      modified: (path) => {
        events.push(`modified:${path}`)
      },
      deleted: (path) => {
        events.push(`deleted:${path}`)
      },
    })

    await storage.put('a.md', SOURCE)
    await storage.put('a.md', `${SOURCE}ещё\n`)
    await storage.remove('a.md')

    expect(events).toEqual(['created:a.md', 'modified:a.md', 'deleted:a.md'])
  })

  it('кэш свойств читает маркер; без свойств или файла — разобрано без frontmatter', () => {
    const storage = createMemoryTaskStorage({ files: { 'a.md': SOURCE, 'b.md': 'без свойств' } })

    expect(storage.cachedFrontmatter('a.md')).toEqual({ resolved: true, frontmatter: { taskcontext: 'task', id: '01ARZ3NDEKTSV4RRFFQ6G9W9Q0', status: 'active' } })
    expect(storage.cachedFrontmatter('b.md')).toEqual({ resolved: true, frontmatter: null })
    expect(storage.cachedFrontmatter('нет.md')).toEqual({ resolved: true, frontmatter: null })
  })

  it('непрогретый кэш отвечает, что не готов, пока не пришёл metadataResolved', () => {
    const storage = createMemoryTaskStorage({ files: { 'a.md': SOURCE }, unresolved: true })

    expect(storage.cachedFrontmatter('a.md')).toEqual({ resolved: false })

    const resolved: number[] = []
    storage.subscribe({ metadataResolved: () => {
      resolved.push(1)
    } })
    storage.fireMetadataResolved()

    expect(storage.cachedFrontmatter('a.md')).toEqual({ resolved: true, frontmatter: { taskcontext: 'task', id: '01ARZ3NDEKTSV4RRFFQ6G9W9Q0', status: 'active' } })
    expect(resolved).toHaveLength(1)
  })

  it('отписка снимает все обработчики', async () => {
    const storage = createMemoryTaskStorage()
    const events: string[] = []
    const unsubscribe = storage.subscribe({ modified: (path) => {
      events.push(path)
    } })

    unsubscribe()
    await storage.put('a.md', SOURCE)

    expect(events).toEqual([])
  })
})
