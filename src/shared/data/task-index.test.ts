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

/** Хранилище над картой файлов, чьё чтение можно придержать: тест решает, когда и что оно вернёт. */
function holdableStorage(files: Map<string, string>) {
  const heldReads: Array<{ text: string | null, release: (text: string | null) => void }> = []
  let holdNextRead = false
  const storage: TaskStorage = {
    read: async (path) => {
      const text = files.get(path) ?? null
      if (holdNextRead) {
        holdNextRead = false
        const { promise, resolve } = Promise.withResolvers<string | null>()
        heldReads.push({ text, release: resolve })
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
    cachedFrontmatter: () => ({ resolved: false }),
    resolveLink: () => null,
    subscribe: () => () => {},
  }
  const holdNext = (): void => {
    holdNextRead = true
  }
  return { storage, heldReads, holdNext }
}

/** Доводит микрозадачи до придержанного чтения — без часов и таймеров. */
async function flushToRead(): Promise<void> {
  for (let i = 0; i < 10; i++)
    await Promise.resolve()
}

describe('TaskIndex — забытый путь во время чтения', () => {
  const PATH = 'Задачи/Задача.md'

  it('удаление во время чтения не воскрешает путь', async () => {
    const files = new Map([[PATH, taskFile(T0)]])
    const { storage, heldReads, holdNext } = holdableStorage(files)
    const index = new TaskIndex(storage)
    await index.sync(PATH)
    expect(index.task(ID)?.updated_at).toBe(T0)

    // Чтение замирает со старым снимком; файл удаляют и путь забывают.
    holdNext()
    const stale = index.sync(PATH)
    await flushToRead()
    expect(heldReads).toHaveLength(1)
    files.delete(PATH)
    expect(index.forget(PATH)).toEqual([ID])
    expect(index.task(ID)).toBeNull()

    // Отставшее чтение доезжает со старым текстом — индекс его не применяет.
    heldReads[0]!.release(heldReads[0]!.text)
    await stale
    expect(index.task(ID)).toBeNull()
    expect(index.brokenAt(PATH)).toBeNull()
  })

  it('переименование во время чтения не оставляет два пути с одним id', async () => {
    const oldPath = 'Задачи/Старое.md'
    const newPath = 'Задачи/Новое.md'
    const files = new Map([[oldPath, taskFile(T0)]])
    const { storage, heldReads, holdNext } = holdableStorage(files)
    const index = new TaskIndex(storage)
    await index.sync(oldPath)

    holdNext()
    const stale = index.sync(oldPath)
    await flushToRead()
    expect(heldReads).toHaveLength(1)

    // Файл переехал: старый путь забыт, новый прочитан.
    files.delete(oldPath)
    files.set(newPath, taskFile(T2))
    expect(index.forget(oldPath)).toEqual([ID])
    await index.sync(newPath)
    expect(index.task(ID)?.updated_at).toBe(T2)

    // Отставшее чтение старого пути не дублирует задачу под одним id.
    heldReads[0]!.release(heldReads[0]!.text)
    await stale
    expect(index.pathOf(ID)).toBe(newPath)
    expect(index.task(ID)?.updated_at).toBe(T2)
    expect(index.brokenItem(ID)).toBeNull()
  })
})

describe('TaskIndex — кэш метаданных и чтения', () => {
  const TASK_PATH = 'Задачи/Задача.md'
  const NOTE_PATH = 'Заметки/Просто.md'
  const FOREIGN_PATH = 'Прочее/Не задача.md'

  /** Карта файлов, кэш свойств к ней и счётчик чтений: тест прогревает кэш сам. */
  function countingStorage(files: Map<string, string>, resolved: boolean) {
    const reads: string[] = []
    const frontmatter = new Map<string, Record<string, unknown> | null>([
      [TASK_PATH, { taskcontext: 'task' }],
      [FOREIGN_PATH, { status: 'draft' }],
      [NOTE_PATH, null],
    ])
    const storage: TaskStorage = {
      read: async (path) => {
        reads.push(path)
        return files.get(path) ?? null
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
      cachedFrontmatter: path => (resolved ? { resolved: true, frontmatter: frontmatter.get(path) ?? null } : { resolved: false }),
      resolveLink: () => null,
      subscribe: () => () => {},
    }
    return { storage, reads }
  }

  function allFiles(): Map<string, string> {
    return new Map([
      [TASK_PATH, taskFile(T0)],
      [NOTE_PATH, 'просто текст без свойств'],
      [FOREIGN_PATH, '---\nstatus: draft\n---\n\nтекст'],
    ])
  }

  it('тёплый кэш: разобранные свойства без маркера избавляют от чтения ради маркера', async () => {
    const { storage, reads } = countingStorage(allFiles(), true)
    const index = new TaskIndex(storage)

    await index.rebuildAll()

    // Файл с маркером читается ради документа; заметка без свойств и файл
    // со свойствами без маркера — не читаются вовсе.
    expect(reads).toEqual([TASK_PATH])
    expect(index.allTasks().map(task => task.id)).toEqual([ID])
  })

  it('холодный кэш: маркер ищется в тексте каждого файла', async () => {
    const { storage, reads } = countingStorage(allFiles(), false)
    const index = new TaskIndex(storage)

    await index.rebuildAll()

    expect(reads.sort()).toEqual([TASK_PATH, NOTE_PATH, FOREIGN_PATH].sort())
    expect(index.allTasks().map(task => task.id)).toEqual([ID])
  })
})

describe('TaskIndex — пояснение связи (4.3)', () => {
  const A_ID = '01ARZ3NDEKTSV4RRFFQ6G00001'
  const B_ID = '01ARZ3NDEKTSV4RRFFQ6G00002'
  const A_PATH = 'Задачи/А.md'
  const B_PATH = 'Задачи/Б.md'

  /** Файл задачи со списком related. */
  function file(id: string, related: string[]): string {
    const relations = related.length === 0 ? [] : [`related: [${related.map(text => `"${text}"`).join(', ')}]`]
    return [
      '---',
      'taskcontext: task',
      `id: ${id}`,
      'status: active',
      `created: ${T0}`,
      `updated: ${T0}`,
      ...relations,
      '---',
      '',
      '## Focus',
      '',
    ].join('\n')
  }

  /** Хранилище над картой файлов; ссылка разрешается по названию файла, как в vault. */
  function linkStorage(files: Map<string, string>): TaskStorage {
    const byTitle = new Map([...files.keys()].map(path => [path.slice(path.lastIndexOf('/') + 1, -'.md'.length), path]))
    return {
      read: async path => files.get(path) ?? null,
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
      cachedFrontmatter: () => ({ resolved: false }),
      resolveLink: linkpath => byTitle.get(linkpath) ?? null,
      subscribe: () => () => {},
    }
  }

  it('TaskRelation обеих сторон несёт одно и то же explanation', async () => {
    const files = new Map([
      [A_PATH, file(A_ID, ['[[Б|нужна общая командная строка]]'])],
      [B_PATH, file(B_ID, [])],
    ])
    const index = new TaskIndex(linkStorage(files))
    await index.rebuildAll()

    const fromHolder = index.task(A_ID)?.relations[0]
    const fromOther = index.task(B_ID)?.relations[0]

    expect(fromHolder?.explanation).toBe('нужна общая командная строка')
    expect(fromOther?.explanation).toBe('нужна общая командная строка')
  })

  it('алиас, вписанный руками в markdown, виден на обратной стороне', async () => {
    const files = new Map([
      [A_PATH, file(A_ID, [])],
      [B_PATH, file(B_ID, ['[[А#Раздел|пояснение]]'])],
    ])
    const index = new TaskIndex(linkStorage(files))
    await index.rebuildAll()

    // Ребро хранится в файле Б, задача А видит его со своей стороны.
    const seen = index.task(A_ID)?.relations[0]
    expect(seen?.explanation).toBe('пояснение')
  })

  it('склейка ребра из двух файлов берёт пояснение первого держателя', async () => {
    const files = new Map([
      [A_PATH, file(A_ID, ['[[Б|первое пояснение]]'])],
      [B_PATH, file(B_ID, ['[[А|второе пояснение]]'])],
    ])
    const index = new TaskIndex(linkStorage(files))
    await index.rebuildAll()

    // Ребро одно — держателей два, пояснение берётся у первой держащей записи.
    const edges = index.relations()
    expect(edges).toHaveLength(1)
    expect(edges[0]!.holders).toHaveLength(2)
    expect(edges[0]!.explanation).toBe('первое пояснение')

    // Обе стороны читают одно и то же пояснение склеенного ребра.
    expect(index.task(A_ID)?.relations[0]?.explanation).toBe('первое пояснение')
    expect(index.task(B_ID)?.relations[0]?.explanation).toBe('первое пояснение')
  })
})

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
      cachedFrontmatter: () => ({ resolved: false }),
      resolveLink: () => null,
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
