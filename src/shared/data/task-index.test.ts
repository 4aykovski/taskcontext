import type { TaskStorage } from './storage'
import { describe, expect, it } from 'bun:test'
import { TaskIndex } from './task-index'

const ID = '01ARZ3NDEKTSV4RRFFQ6G00001'
const T0 = '2026-12-06T10:00:00.000Z'
const T2 = '2026-12-06T12:00:00.000Z'

/** Минимальный файл задачи: свойства и раздел Focus, `updated` — как заявлено. */
function taskFile(updated: string): string {
  return [
    '---',
    'taskcontext: task',
    `id: ${ID}`,
    'status: active',
    `created: ${T0}`,
    `updated: ${updated}`,
    '---',
    '',
    '## Focus',
    '',
  ].join('\n')
}

describe('TaskIndex — перестроение', () => {
  it('чтения одного пути не переезжают друг друга: в индексе свежий текст файла', async () => {
    const files = new Map([['Задачи/Задача.md', taskFile(T0)]])
    // Чтения можно придержать: тест отпускает снимки в выбранном порядке —
    // так воспроизводится отставание чтения от записи живого хранилища.
    const heldReads: Array<{ text: string | null, release: (text: string | null) => void }> = []
    let holdNextRead = false
    const storage: TaskStorage = {
      read: async (path) => {
        const text = files.get(path) ?? null
        if (holdNextRead) {
          const { promise, resolve } = Promise.withResolvers<string | null>()
          heldReads.push({ text, release: resolve })
          holdNextRead = false
          return promise
        }
        return text
      },
      process: async () => {
        throw new Error('не нужен')
      },
      create: async () => {
        throw new Error('не нужен')
      },
      rename: async () => {
        throw new Error('не нужен')
      },
      listMarkdownFiles: () => [...files.keys()],
      cachedFrontmatter: () => null,
      subscribe: () => () => {},
    }
    const index = new TaskIndex(storage)
    const path = 'Задачи/Задача.md'
    await index.sync(path)
    expect(index.task(ID)?.updated_at).toBe(T0)

    // Первое чтение замирает со старым снимком, файл успевает обновиться,
    // второе чтение снимает уже свежий текст — и доезжает первым.
    holdNextRead = true
    const first = index.sync(path)
    files.set(path, taskFile(T2))
    holdNextRead = true
    const second = index.sync(path)

    // Микрозадачи доводят обе операции до их чтений — без часов и таймеров.
    for (let i = 0; i < 10; i++) {
      await Promise.resolve()
    }

    if (heldReads.length === 2) {
      // Чтения пошли вразнобой: свежее завершается первым, устаревшее — последним.
      heldReads[1]!.release(heldReads[1]!.text)
      await second
      heldReads[0]!.release(heldReads[0]!.text)
      await first
    }
    else {
      // Очередь одного пути держит порядок: отпускаем снимки по мере чтений.
      heldReads[0]!.release(heldReads[0]!.text)
      await first
      for (const held of heldReads.splice(0)) {
        held.release(held.text)
      }
      await second
    }

    // Как бы ни доезжали чтения, индекс обязан держать состояние файла.
    expect(index.task(ID)?.updated_at).toBe(T2)
  })
})
