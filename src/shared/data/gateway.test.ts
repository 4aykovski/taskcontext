import type { MemoryTaskStorage } from './memory-storage'
import type { TaskStorage } from './storage'
import type { Task } from '@/model'
import { describe, expect, it } from 'bun:test'
import { T0, T1, T2, T3, testId } from '@/domain/test-helpers'
import { ConflictError, FIELD_RULE_TEXTS, ValidationError } from '@/model'
import { BrokenTaskError, createTaskGateway } from './gateway'
import { createMemoryTaskStorage } from './memory-storage'

/** Обёртка шлюза над хранилищем в памяти с передвигаемой стрелкой часов. */
async function makeGateway(options: {
  files?: Record<string, string>
  folder?: string
  unresolved?: boolean
} = {}) {
  const storage = createMemoryTaskStorage({ files: options.files, unresolved: options.unresolved })
  let folder = options.folder ?? 'Задачи'
  let tick = 0

  const gateway = await createTaskGateway({
    storage,
    now: () => new Date(Date.parse(T0) + tick * 3_600_000).toISOString(),
    nextId: () => {
      tick += 1
      return testId(tick + 2)
    },
    getTasksFolder: () => folder,
  })

  return {
    storage,
    gateway,
    setFolder(next: string) {
      folder = next
    },
    setClock(next: string) {
      tick = Math.round((Date.parse(next) - Date.parse(T0)) / 3_600_000)
    },
  }
}

/** Файл задачи: минимальный канонический документ по ADR 0009. */
function taskFile(overrides: {
  id?: string
  title?: string
  status?: string
  category?: string
  tags?: string
  deadline?: string
  created?: string
  updated?: string
  completed?: string
  archived?: string
  focus?: string
  body?: string
}): string {
  const o = {
    id: '01ARZ3NDEKTSV4RRFFQ6G00001',
    status: 'active',
    created: T0,
    updated: T0,
    focus: '',
    body: '',
    ...overrides,
  }
  return `${[
    '---',
    'taskcontext: task',
    `id: ${o.id}`,
    `status: ${o.status}`,
    o.category === undefined ? '' : `category: ${o.category}`,
    o.tags === undefined ? '' : `tags: [${o.tags}]`,
    o.deadline === undefined ? '' : `deadline: ${o.deadline}`,
    `created: ${o.created}`,
    `updated: ${o.updated}`,
    `completed: ${o.completed ?? ''}`,
    `archived: ${o.archived ?? ''}`,
    '---',
    '',
    '## Focus',
    '',
    o.focus,
    '',
    o.body,
  ].filter(line => line !== '').join('\n')}\n`
}

const ids = (items: Array<{ id: string }>) => items.map(item => item.id)

/** Хранилище-делегат над памятью: создание может портить текст записи — для проверок «что скажет файл». */
function wrappedStorage(base: MemoryTaskStorage, corrupt?: (source: string) => string): TaskStorage {
  return {
    read: path => base.read(path),
    process: (path, rewrite) => base.process(path, rewrite),
    create: (path, source) => base.create(path, corrupt === undefined ? source : corrupt(source)),
    rename: (path, newPath) => base.rename(path, newPath),
    listMarkdownFiles: () => base.listMarkdownFiles(),
    cachedFrontmatter: path => base.cachedFrontmatter(path),
    resolveLink: (linkpath, sourcePath) => base.resolveLink(linkpath, sourcePath),
    subscribe: handlers => base.subscribe(handlers),
  }
}

describe('Шлюз: создание и чтение', () => {
  it('создаёт файл в папке настроек с маркером и читает документ обратно', async () => {
    const { storage, gateway } = await makeGateway()

    const task = await gateway.createTask({ title: 'Дизайн сводки' })

    expect(task.title).toBe('Дизайн сводки')
    expect(task.status).toBe('active')
    expect(task.created_at).toBe(task.updated_at)
    expect(storage.listMarkdownFiles()).toContain('Задачи/Дизайн сводки.md')
    expect(await storage.read('Задачи/Дизайн сводки.md')).toContain('taskcontext: task')
    expect(await gateway.getTask(task.id)).toEqual(task)
  })

  it('название хранит обрезанным по краям', async () => {
    const { gateway } = await makeGateway()

    const task = await gateway.createTask({ title: '  Сводка  ' })

    expect(task.title).toBe('Сводка')
  })

  it('запретные символы названия заменяются в имени файла', async () => {
    const { storage, gateway } = await makeGateway()

    const task = await gateway.createTask({ title: 'Отчёт: финал/2?' })

    // Хвостовой прочерк остаётся: обрезаются только точки и пробелы.
    expect(task.title).toBe('Отчёт- финал-2-')
    expect(await storage.read('Задачи/Отчёт- финал-2-.md')).not.toBeNull()
  })

  it('повтор названия получает суффикс « 2» без учёта регистра', async () => {
    const { storage, gateway } = await makeGateway()

    const first = await gateway.createTask({ title: 'Задача' })
    const second = await gateway.createTask({ title: 'Задача' })
    const third = await gateway.createTask({ title: 'ЗАДАЧА' })

    expect(await storage.read(`Задачи/Задача.md`)).not.toBeNull()
    expect(second.title).toBe('Задача 2')
    expect(await storage.read(`Задачи/Задача 2.md`)).not.toBeNull()
    expect(third.title).toBe('ЗАДАЧА 3')
    expect(first.id).not.toBe(second.id)
  })

  it('пустое после замены имя падает на id задачи', async () => {
    const { storage, gateway } = await makeGateway()

    const task = await gateway.createTask({ title: '. ..' })

    expect(task.title).toBe(task.id)
    expect(await storage.read(`Задачи/${task.id}.md`)).not.toBeNull()
  })

  it('заявка с пустым названием отклоняется, файл не создаётся', async () => {
    const { storage, gateway } = await makeGateway()

    const failure = await gateway.createTask({ title: '   ' }).catch((error: Error) => error)
    expect(failure).toBeInstanceOf(ValidationError)
    if (failure instanceof ValidationError) {
      expect(failure.fields.title).toBeDefined()
    }
    expect(storage.listMarkdownFiles()).toEqual([])
  })

  it('название с решёткой отклоняется на поле title — файл по нему не построить и не связать', async () => {
    const { storage, gateway } = await makeGateway()

    // «C# рефакторинг»: `#` в wikilink читается подзаголовком — соседняя
    // задача по такому названию не разрешается (ADR 0009, ADR 0010).
    const failure = await gateway.createTask({ title: 'C# рефакторинг' }).catch((error: Error) => error)
    expect(failure).toBeInstanceOf(ValidationError)
    if (failure instanceof ValidationError) {
      expect(failure.fields.title).toEqual(FIELD_RULE_TEXTS.title_characters)
    }
    expect(storage.listMarkdownFiles()).toEqual([])
  })

  it('папка берётся на каждый вызов — смена настройки действует без пересборки шлюза', async () => {
    const { storage, gateway, setFolder } = await makeGateway()

    await gateway.createTask({ title: 'Первая' })
    setFolder('Другие')
    await gateway.createTask({ title: 'Вторая' })

    expect(storage.listMarkdownFiles()).toEqual(['Задачи/Первая.md', 'Другие/Вторая.md'])
  })

  it('папка с хвостовым слэшем работает как без него: суффикс « 2», один путь на задачу', async () => {
    const { storage, gateway } = await makeGateway({ folder: 'TaskContext/' })

    const first = await gateway.createTask({ title: 'Задача' })
    const second = await gateway.createTask({ title: 'Задача' })

    expect(second.title).toBe('Задача 2')
    expect(storage.listMarkdownFiles().sort()).toEqual(['TaskContext/Задача 2.md', 'TaskContext/Задача.md'])
    expect(await gateway.getTask(first.id).then(task => task.title)).toBe('Задача')
    expect(await gateway.getTask(second.id).then(task => task.title)).toBe('Задача 2')
    expect(gateway.listBrokenTasks()).toEqual([])
  })

  it('корень vault как папка: файлы лежат без папки', async () => {
    const { storage, gateway } = await makeGateway({ folder: '/' })

    const task = await gateway.createTask({ title: 'Корневая' })

    expect(storage.listMarkdownFiles()).toEqual(['Корневая.md'])
    expect(await gateway.getTask(task.id).then(doc => doc.title)).toBe('Корневая')
  })

  it('запись, из которой файл вышел сломанным, отклоняется BrokenTaskError без отката', async () => {
    const base = createMemoryTaskStorage()
    const gateway = await createTaskGateway({
      storage: wrappedStorage(base, source => source.replace('status: active\n', '')),
      now: () => T0,
      nextId: () => testId(1),
      getTasksFolder: () => 'Задачи',
    })

    const failure = await gateway.createTask({ title: 'Задача' }).catch((error: Error) => error)

    expect(failure).toBeInstanceOf(BrokenTaskError)
    if (failure instanceof BrokenTaskError) {
      expect(failure.id).not.toBeNull()
      expect(failure.problems.length).toBeGreaterThan(0)
    }
    // Файл не откатывается: он создан и числится нарушенным.
    const text = await base.read('Задачи/Задача.md')
    expect(text).toContain('taskcontext: task')
    expect(text).not.toContain('status:')
    expect(gateway.listBrokenTasks()).toHaveLength(1)
  })
})

describe('Шлюз: запись, которую файл не удержит', () => {
  it('название ссылки с закрывающей скобкой отклоняется ValidationError до записи', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })
    const before = await storage.read('Задачи/Задача.md')

    const failure = await gateway.createLink(created.id, { url: 'https://example.com', title: '[WIP] docs' }).catch((error: Error) => error)

    expect(failure).toBeInstanceOf(ValidationError)
    if (failure instanceof ValidationError) {
      expect(failure.fields.Links).toBeDefined()
    }
    expect(await storage.read('Задачи/Задача.md')).toBe(before)
  })

  it('перевод строки в названии шага и в тексте вопроса отклоняется до записи', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })
    const before = await storage.read('Задачи/Задача.md')

    const stepFailure = await gateway.createStep(created.id, 'первая строка\nвторая строка').catch((error: Error) => error)
    const questionFailure = await gateway.createQuestion(created.id, 'вопрос\nсо второй строки').catch((error: Error) => error)

    expect(stepFailure).toBeInstanceOf(ValidationError)
    if (stepFailure instanceof ValidationError) {
      expect(stepFailure.fields.Steps).toBeDefined()
    }
    expect(questionFailure).toBeInstanceOf(ValidationError)
    if (questionFailure instanceof ValidationError) {
      expect(questionFailure.fields.Questions).toBeDefined()
    }
    expect(await storage.read('Задачи/Задача.md')).toBe(before)
  })

  it('валидная запись по-прежнему один вызов process', async () => {
    const base = createMemoryTaskStorage()
    let processCalls = 0
    const storage: TaskStorage = {
      read: path => base.read(path),
      process: (path, rewrite) => {
        processCalls += 1
        return base.process(path, rewrite)
      },
      create: (path, source) => base.create(path, source),
      rename: (path, newPath) => base.rename(path, newPath),
      listMarkdownFiles: () => base.listMarkdownFiles(),
      cachedFrontmatter: path => base.cachedFrontmatter(path),
      resolveLink: () => null,
      subscribe: handlers => base.subscribe(handlers),
    }
    const gateway = await createTaskGateway({ storage, now: () => T0, nextId: () => testId(1), getTasksFolder: () => 'Задачи' })
    const created = await gateway.createTask({ title: 'Задача' })
    processCalls = 0

    await gateway.createStep(created.id, 'Шаг')

    expect(processCalls).toBe(1)
  })
})

describe('Шлюз: правка деталей и переименование', () => {
  it('патч меняет только присутствующие поля и двигает updated_at', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const updated = await gateway.updateTask(created.id, { focus: 'Цель', category: 'Работа', tags: ['ui'], deadline: '2026-12-12' })

    expect(updated.focus).toBe('Цель')
    expect(updated.category).toBe('Работа')
    expect(updated.tags).toEqual(['ui'])
    expect(updated.deadline).toBe('2026-12-12')
    expect(updated.created_at).toBe(created.created_at)
    expect(Date.parse(updated.updated_at)).toBeGreaterThan(Date.parse(created.updated_at))
  })

  it('патч без реальных изменений не двигает updated_at', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача', focus: 'Цель' })

    const updated = await gateway.updateTask(created.id, { focus: 'Цель' })

    expect(updated.updated_at).toBe(created.updated_at)
  })

  it('смена названия переименовывает файл', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Старое название' })

    const updated = await gateway.updateTask(created.id, { title: 'Новое название' })

    expect(updated.title).toBe('Новое название')
    expect(await storage.read('Задачи/Новое название.md')).not.toBeNull()
    expect(await storage.read('Задачи/Старое название.md')).toBeNull()
    expect(await gateway.getTask(created.id).then(task => task.title)).toBe('Новое название')
  })

  it('смена названия на занятое получает суффикс', async () => {
    const { storage, gateway } = await makeGateway()
    await gateway.createTask({ title: 'Чужое' })
    const created = await gateway.createTask({ title: 'Своё' })

    const updated = await gateway.updateTask(created.id, { title: 'Чужое' })

    expect(updated.title).toBe('Чужое 2')
    expect(await storage.read('Задачи/Чужое 2.md')).not.toBeNull()
  })

  it('чужая и несуществующая задача — not found', async () => {
    const { gateway } = await makeGateway()

    expect(gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G99999')).rejects.toThrow('Задача не найдена')
    expect(gateway.updateTask('01ARZ3NDEKTSV4RRFFQ6G99999', { focus: 'x' })).rejects.toThrow('Задача не найдена')
  })
})

describe('Шлюз: операции над документом', () => {
  it('первый шаг, завершение ходом, отмена хода и правка шага', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const step = await gateway.createStep(created.id, 'Первый шаг')
    expect(step.done).toBe(false)
    expect((await gateway.getTask(created.id)).current_step?.title).toBe('Первый шаг')

    const advanced = await gateway.advanceStep(created.id, step.id, 'Второй шаг')
    expect(advanced.done.completed_at).not.toBeNull()
    expect(advanced.next.title).toBe('Второй шаг')
    expect((await gateway.getTask(created.id)).current_step?.title).toBe('Второй шаг')

    const undone = await gateway.undoAdvanceStep(created.id, step.id)
    expect(undone.done.id).toBe(step.id)
    expect((await gateway.getTask(created.id)).steps).toHaveLength(1)

    const edited = await gateway.updateStep(created.id, step.id, { title: 'Переименованный', description: 'Детали' })
    expect(edited.title).toBe('Переименованный')
    expect(edited.description).toBe('Детали')
  })

  it('шаг уже завершён — конфликт с кодом, название отвергается до записи', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })
    const step = await gateway.createStep(created.id, 'Первый')
    await gateway.advanceStep(created.id, step.id, 'Второй')

    const failure = await gateway.advanceStep(created.id, step.id, 'Третий').catch((error: Error) => error)
    expect(failure).toBeInstanceOf(ConflictError)
    if (failure instanceof ConflictError) {
      expect(failure.code).toBe('step_already_completed')
    }

    const titleFailure = await gateway.updateStep(created.id, step.id, { title: 'Новое' }).catch((error: Error) => error)
    expect(titleFailure).toBeInstanceOf(ConflictError)
  })

  it('заметки: создание, правка, удаление', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const note = await gateway.createNote(created.id, 'Наблюдение')
    expect(note.updated_at).toBe(note.created_at)

    const edited = await gateway.updateNote(created.id, note.id, 'Другое наблюдение')
    expect(edited.text).toBe('Другое наблюдение')

    await gateway.deleteNote(created.id, note.id)
    expect((await gateway.getTask(created.id)).notes).toEqual([])
    expect(gateway.deleteNote(created.id, note.id)).rejects.toThrow('Заметка не найдена')
  })

  it('вопросы: создание, решение, возврат, удаление — повтор идемпотентен', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const question = await gateway.createQuestion(created.id, 'Что при пустом вводе?')
    expect(question.resolved).toBe(false)

    const resolved = await gateway.resolveQuestion(created.id, question.id)
    expect(resolved.resolved).toBe(true)
    expect(resolved.resolved_at).not.toBeNull()

    const resolvedAgain = await gateway.resolveQuestion(created.id, question.id)
    expect(resolvedAgain.resolved_at).toBe(resolved.resolved_at)

    const reopened = await gateway.reopenQuestion(created.id, question.id)
    expect(reopened.resolved).toBe(false)

    await gateway.deleteQuestion(created.id, question.id)
    expect((await gateway.getTask(created.id)).questions).toEqual([])
    expect(gateway.deleteQuestion(created.id, question.id)).rejects.toThrow('Вопрос не найден')
  })

  it('ссылки: пустое название заменяется доменом', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const link = await gateway.createLink(created.id, { url: 'https://www.example.com/path' })

    expect(link.title).toBe('example.com')
    await gateway.deleteLink(created.id, link.id)
    expect((await gateway.getTask(created.id)).links).toEqual([])
  })

  it('план: пункты с позициями с единицы, удаление пересчитывает позиции', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const first = await gateway.createPlanItem(created.id, 'Первый пункт')
    const second = await gateway.createPlanItem(created.id, 'Второй пункт')
    expect(first.position).toBe(1)
    expect(second.position).toBe(2)

    const edited = await gateway.updatePlanItem(created.id, second.id, 'Другой текст')
    expect(edited.position).toBe(2)

    await gateway.deletePlanItem(created.id, first.id)
    const doc = await gateway.getTask(created.id)
    expect(doc.plan).toHaveLength(1)
    expect(doc.plan[0].position).toBe(1)
  })

  it('переходы статуса держат моменты завершения и архивации', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const completed = await gateway.completeTask(created.id)
    expect(completed.status).toBe('completed')
    expect(completed.completed_at).not.toBeNull()

    const failure = await gateway.completeTask(created.id).catch((error: Error) => error)
    expect(failure).toBeInstanceOf(ConflictError)
    if (failure instanceof ConflictError) {
      expect(failure.code).toBe('task_not_active')
    }

    const reopened = await gateway.reopenTask(created.id)
    expect(reopened.status).toBe('active')
    expect(reopened.completed_at).toBeNull()

    const archived = await gateway.archiveTask(created.id)
    expect(archived.status).toBe('archived')
    expect(archived.completed_at).toBeNull()

    const unarchived = await gateway.unarchiveTask(created.id)
    expect(unarchived.status).toBe('active')

    const completedAgain = await gateway.completeTask(created.id)
    const archivedAgain = await gateway.archiveTask(created.id)
    expect(archivedAgain.completed_at).toBe(completedAgain.completed_at)
    expect((await gateway.unarchiveTask(created.id)).status).toBe('completed')
  })

  it('валидация заявки поднимает карту полей, файл не меняется', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })
    const before = await storage.read(`Задачи/Задача.md`)

    try {
      await gateway.createNote(created.id, '   ')
      expect.unreachable()
    }
    catch (error) {
      expect((error as Error).name).toBe('ValidationError')
    }

    expect(await storage.read(`Задачи/Задача.md`)).toBe(before)
  })
})

describe('Шлюз: индекс', () => {
  it('при старте индексируются только файлы с маркером', async () => {
    const { gateway } = await makeGateway({
      files: {
        'Задачи/Первая.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00001', title: 'Первая' }),
        'Второе.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00002', title: 'Второе' }),
        'Задачи/Заметка.md': '# просто заметка',
      },
    })

    const page = await gateway.listTasks({})

    expect(page.total).toBe(2)
    expect(page.counts).toEqual({ active: 2, completed: 0, archived: 0 })
    expect(await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00001').then(task => task.title)).toBe('Первая')
  })

  it('непрогретый кэш: созданная задача сразу принимает шаг и читается', async () => {
    const { gateway } = await makeGateway({ unresolved: true })

    const created = await gateway.createTask({ title: 'Задача' })
    const step = await gateway.createStep(created.id, 'Первый шаг')

    expect(step.done).toBe(false)
    expect((await gateway.getTask(created.id)).current_step?.title).toBe('Первый шаг')
  })

  it('непрогретый кэш: сломанный файл с маркером в тексте виден как нарушенный', async () => {
    const { gateway } = await makeGateway({
      files: { 'Задачи/Битая.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00044', status: 'bogus' }) },
      unresolved: true,
    })

    const items = gateway.listBrokenTasks()
    expect(items).toHaveLength(1)
    expect(items[0].id).toBe('01ARZ3NDEKTSV4RRFFQ6G00044')
  })

  it('непрогретый кэш: индекс судит по маркеру в тексте, metadataResolved ничего не меняет', async () => {
    const { storage, gateway } = await makeGateway({
      files: { 'Задачи/Первая.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00001' }) },
      unresolved: true,
    })

    expect((await gateway.listTasks({})).total).toBe(1)

    await storage.fireMetadataResolved()

    expect((await gateway.listTasks({})).total).toBe(1)
  })

  it('внешняя правка файла видна в документе', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    await storage.put('Задачи/Задача.md', taskFile({
      id: created.id,
      title: 'Задача',
      focus: 'Правка руками',
      updated: T2,
    }))

    const task = await gateway.getTask(created.id)
    expect(task.focus).toBe('Правка руками')
    expect(task.updated_at).toBe(T2)
  })

  it('внешний файл с маркером попадает в индекс по событию создания', async () => {
    const { storage, gateway } = await makeGateway()

    await storage.put('Задачи/Снаружи.md', taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00042' }))

    expect((await gateway.listTasks({})).total).toBe(1)
    expect(await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00042').then(task => task.title)).toBe('Снаружи')
  })

  it('маркер, добавленный позже, делает файл задачей', async () => {
    const { storage, gateway } = await makeGateway()
    await storage.put('Задачи/Позже.md', '---\nid: 01ARZ3NDEKTSV4RRFFQ6G00043\n---\n')
    expect((await gateway.listTasks({})).total).toBe(0)

    await storage.put('Задачи/Позже.md', taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00043' }))

    expect((await gateway.listTasks({})).total).toBe(1)
  })

  it('удаление файла убирает задачу из индекса', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    await storage.remove(`Задачи/Задача.md`)

    expect(gateway.getTask(created.id)).rejects.toThrow('Задача не найдена')
    expect((await gateway.listTasks({})).total).toBe(0)
  })

  it('внешнее переименование файла меняет название задачи', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Старое' })

    await storage.rename('Задачи/Старое.md', 'Задачи/Новое.md')

    const task = await gateway.getTask(created.id)
    expect(task.title).toBe('Новое')
    expect((await gateway.listTasks({})).items[0].title).toBe('Новое')
  })

  it('сломанный файл попадает в перечень нарушенных и не отдаётся как документ', async () => {
    const { storage, gateway } = await makeGateway()
    await storage.put('Задачи/Битая.md', taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00044', status: 'bogus' }))

    const broken = gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00044')
    expect(broken).rejects.toThrow(BrokenTaskError)

    const items = gateway.listBrokenTasks()
    expect(items).toHaveLength(1)
    expect(items[0].id).toBe('01ARZ3NDEKTSV4RRFFQ6G00044')
    expect(items[0].title).toBe('Битая')
    expect(items[0].problems.length).toBeGreaterThan(0)

    expect((await gateway.listTasks({})).total).toBe(0)
    expect(Object.values(await gateway.getTaskCounts())).toEqual([0, 0, 0])
    expect((await gateway.searchTasks({ q: 'битая' })).items).toEqual([])
  })

  it('сломанный файл вне маркера не числится нарушенным', async () => {
    const { gateway } = await makeGateway({ files: { 'Задачи/Заметка.md': '# без маркера' } })

    expect(gateway.listBrokenTasks()).toEqual([])
  })

  it('два файла с одним id — нарушение для обоих, запись отклоняется', async () => {
    const { storage, gateway } = await makeGateway({
      files: {
        'Задачи/Первая.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00045', title: 'Первая' }),
        'Другие/Вторая.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00045', title: 'Вторая' }),
      },
    })

    const items = gateway.listBrokenTasks()
    expect(items).toHaveLength(2)
    expect(items.every(item => item.id === '01ARZ3NDEKTSV4RRFFQ6G00045')).toBe(true)
    expect(items.every(item => item.problems.length === 1)).toBe(true)

    expect(gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00045')).rejects.toThrow(BrokenTaskError)
    expect(gateway.completeTask('01ARZ3NDEKTSV4RRFFQ6G00045')).rejects.toThrow(BrokenTaskError)
    expect((await gateway.listTasks({})).total).toBe(0)

    // Один дубль исчез — второй снова чист.
    await storage.remove('Другие/Вторая.md')

    expect(gateway.listBrokenTasks()).toEqual([])
    const task = await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00045')
    expect(task.title).toBe('Первая')
    await gateway.completeTask('01ARZ3NDEKTSV4RRFFQ6G00045')
  })

  it('дубль id не даёт рёбер и карточки соседа — обе стороны нарушены', async () => {
    const { storage, gateway } = await makeGateway()
    const a = await gateway.createTask({ title: 'Альфа' })
    const b = await gateway.createTask({ title: 'Бета' })
    // Связи с обеих сторон: ребро «связана с» держит файл Альфы, ребро
    // «эпик» держит файл Беты — Бета — подзадача Альфы (ключ на хранящей
    // стороне, ADR 0010).
    await gateway.createRelation(a.id, { target_id: b.id, type: 'relates', current_is_source: true })
    await gateway.createRelation(b.id, { target_id: a.id, type: 'epic', current_is_source: false })

    // Второй файл с id Беты: оба файла дубля нарушены.
    await storage.put('Другие/Бета 2.md', taskFile({ id: b.id, title: 'Бета 2' }))

    const broken = gateway.listBrokenTasks()
    expect(broken.map(item => item.title).sort()).toEqual(['Бета', 'Бета 2'])
    expect(broken.every(item => item.id === b.id)).toBe(true)
    expect(gateway.getTask(b.id)).rejects.toThrow(BrokenTaskError)

    // Рёбра — только от чистых задач: ребро Альфы осталось со сырой
    // стороной ссылки, ребро Беты исчезло вместе с её чистотой.
    const relations = await gateway.listRelations()
    expect(relations.items).toHaveLength(1)
    expect(relations.items[0]!.from_id).toBe(a.id)
    expect(relations.items[0]!.to_id).toBe('Бета')

    // Сосед видит «задача удалена», а не карточку продублированной задачи.
    const alpha = await gateway.getTask(a.id)
    expect(alpha.relations).toHaveLength(1)
    expect(alpha.relations[0]!.other).toBeNull()
  })

  it('правка сломанного файла отклоняется с перечнем проблем, файл не трогается', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })
    await storage.put('Задачи/Задача.md', taskFile({ id: created.id, title: 'Задача', status: 'bogus' }))

    try {
      await gateway.completeTask(created.id)
      expect.unreachable()
    }
    catch (error) {
      expect(error).toBeInstanceOf(BrokenTaskError)
      expect((error as BrokenTaskError).problems.length).toBeGreaterThan(0)
    }

    // Файл остался сломанным: запись не дошла.
    expect(await storage.read('Задачи/Задача.md')).toContain('status: bogus')

    // Починили руками — запись прошла.
    await storage.put('Задачи/Задача.md', taskFile({ id: created.id, title: 'Задача', updated: T2 }))
    const task = await gateway.completeTask(created.id)
    expect(task.status).toBe('completed')
  })
})

describe('Шлюз: список, фасеты, счётчики', () => {
  async function seeded() {
    const handle = await makeGateway()
    const { gateway } = handle

    handle.setClock(T0)
    const a = await gateway.createTask({ title: 'Альфа', category: 'Работа', tags: ['срочно'], deadline: '2026-12-10' })
    handle.setClock(T1)
    const b = await gateway.createTask({ title: 'Бета', category: 'Работа', tags: ['дом'], deadline: '2026-12-01' })
    handle.setClock(T2)
    const c = await gateway.createTask({ title: 'Гамма', tags: ['срочно', 'дом'] })
    handle.setClock(T3)
    await gateway.completeTask((await gateway.createTask({ title: 'Дельта', category: 'Дом' })).id)
    const archived = await gateway.createTask({ title: 'Эпсилон' })
    await gateway.archiveTask(archived.id)

    return { ...handle, a, b, c }
  }

  it('умолчания: задачи в работе, по времени изменения, страница 1 по 50', async () => {
    const { a, b, gateway } = await seeded()

    const page = await gateway.listTasks({})

    expect(page.items.map(card => card.title)).toEqual(['Гамма', 'Бета', 'Альфа'])
    expect(page.total).toBe(3)
    expect(page.counts).toEqual({ active: 3, completed: 1, archived: 1 })
    expect(a.updated_at < b.updated_at).toBe(true)
    expect(ids((await gateway.listTasks({})).items)).toEqual(ids(page.items))
  })

  it('сортировка по дедлайну: по возрастанию, без дедлайна в конце', async () => {
    const { gateway } = await seeded()

    const page = await gateway.listTasks({ sort: 'deadline' })

    expect(page.items.map(card => card.title)).toEqual(['Бета', 'Альфа', 'Гамма'])
  })

  it('фильтры: категория точная, теги по «ИЛИ», вместе — «И»', async () => {
    const { gateway } = await seeded()

    expect((await gateway.listTasks({ category: 'Работа' })).items.map(card => card.title)).toEqual(['Бета', 'Альфа'])
    expect((await gateway.listTasks({ tag: ['дом'] })).items.map(card => card.title)).toEqual(['Гамма', 'Бета'])
    expect((await gateway.listTasks({ category: 'Работа', tag: ['дом', 'нет'] })).items.map(card => card.title)).toEqual(['Бета'])
    expect((await gateway.listTasks({ status: 'completed' })).items.map(card => card.title)).toEqual(['Дельта'])
    expect((await gateway.listTasks({ status: 'archived' })).items.map(card => card.title)).toEqual(['Эпсилон'])
    expect((await gateway.listTasks({ category: '' })).total).toBe(3)
  })

  it('страницы: вторая страница и страница за концом с честным total', async () => {
    const { gateway } = await seeded()

    const second = await gateway.listTasks({ page: 2, limit: 2 })
    expect(second.items.map(card => card.title)).toEqual(['Альфа'])
    expect(second.total).toBe(3)

    const beyond = await gateway.listTasks({ page: 99, limit: 2 })
    expect(beyond.items).toEqual([])
    expect(beyond.total).toBe(3)
  })

  it('счётчики трёх статусов без фильтров', async () => {
    const { gateway } = await seeded()

    expect(await gateway.getTaskCounts()).toEqual({ active: 3, completed: 1, archived: 1 })
  })

  it('фасеты: по алфавиту, статус сужает', async () => {
    const { gateway } = await seeded()

    const all = await gateway.getTaskFacets()
    expect(all.categories).toEqual([{ name: 'Дом', count: 1 }, { name: 'Работа', count: 2 }])
    expect(all.tags).toEqual([{ name: 'дом', count: 2 }, { name: 'срочно', count: 2 }])

    const completed = await gateway.getTaskFacets({ status: 'completed' })
    expect(completed.categories).toEqual([{ name: 'Дом', count: 1 }])
    expect(completed.tags).toEqual([])
  })

  it('чужие правила запроса списка отклоняются', async () => {
    const { gateway } = await seeded()

    expect(gateway.listTasks({ page: 0 })).rejects.toThrow('invalid query')
    expect(gateway.listTasks({ limit: 0 })).rejects.toThrow('invalid query')
    expect(gateway.listTasks({ limit: 51 })).rejects.toThrow('invalid query')
    expect(gateway.listTasks({ status: 'bogus' as never })).rejects.toThrow('invalid query')
    expect(gateway.listTasks({ sort: 'bogus' as never })).rejects.toThrow('invalid query')
    expect(gateway.getTaskFacets({ status: 'bogus' as never })).rejects.toThrow('invalid query')
  })
})

describe('Шлюз: поиск', () => {
  async function seeded() {
    const handle = await makeGateway()
    const { gateway } = handle

    handle.setClock(T0)
    const prefix = await gateway.createTask({ title: 'Фильтры сводки' })
    handle.setClock(T1)
    const inside = await gateway.createTask({ title: 'Мои фильтры недели' })
    handle.setClock(T2)
    const other = await gateway.createTask({ title: 'Сортировка', focus: 'Настроить фильтры категорий' })

    handle.setClock(T3)
    const step = await gateway.createTask({ title: 'Инструменты' })
    await gateway.createStep(step.id, 'Богомол')
    const noted = await gateway.createTask({ title: 'Конденсатор' })
    await gateway.createNote(noted.id, 'Слово водопровод спрятано в заметке')
    const archived = await gateway.createTask({ title: 'Терминал склада' })
    await gateway.archiveTask(archived.id)

    return { handle, gateway, prefix, inside, other, step, noted, archived }
  }

  it('ранг: начало названия, вхождение, остальные поля; при равенстве свежее первым', async () => {
    const { gateway, prefix, inside, other } = await seeded()

    const found = await gateway.searchTasks({ q: 'фильтры' })

    expect(ids(found.items)).toEqual([prefix.id, inside.id, other.id])
  })

  it('каждое слово — хотя бы в одно поле; заметки и описания не ищутся', async () => {
    const { gateway, step, noted } = await seeded()

    expect(ids((await gateway.searchTasks({ q: 'богомол' })).items)).toEqual([step.id])
    expect((await gateway.searchTasks({ q: 'водопровод' })).items).toEqual([])
    expect(ids((await gateway.searchTasks({ q: 'терминал' })).items)).not.toContain(noted.id)
  })

  it('все статусы в одном пространстве, лимит режет выдачу, умолчание — 8', async () => {
    const { gateway, archived } = await seeded()

    expect(ids((await gateway.searchTasks({ q: 'терминал' })).items)).toEqual([archived.id])

    const handle = await makeGateway()
    for (let i = 0; i < 9; i++) {
      await handle.gateway.createTask({ title: `Палитра красок ${i}` })
    }
    expect((await handle.gateway.searchTasks({ q: 'палитра' })).items).toHaveLength(8)
    expect((await handle.gateway.searchTasks({ q: 'палитра', limit: 2 })).items).toHaveLength(2)
  })

  it('чужие правила запроса поиска отклоняются', async () => {
    const { gateway } = await seeded()

    expect(gateway.searchTasks({ q: '' })).rejects.toThrow('invalid query')
    expect(gateway.searchTasks({ q: '   ' })).rejects.toThrow('invalid query')
    expect(gateway.searchTasks({ q: 'а'.repeat(201) })).rejects.toThrow('invalid query')
    expect(gateway.searchTasks({ q: 'сводка', limit: 0 })).rejects.toThrow('invalid query')
    expect(gateway.searchTasks({ q: 'сводка', limit: 51 })).rejects.toThrow('invalid query')
    expect((await gateway.searchTasks({ q: 'я' })).items).toBeDefined()
  })
})

describe('Шлюз: подписка', () => {
  it('запись через шлюз доносит новый документ подписчику', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const seen: Array<Task | null> = []
    gateway.subscribe(created.id, (task) => {
      seen.push(task)
    })

    await gateway.createStep(created.id, 'Первый шаг')

    expect(seen).toHaveLength(1)
    expect(seen[0]?.current_step?.title).toBe('Первый шаг')
  })

  it('правка руками в режиме markdown доходит подписчику', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const seen: Array<Task | null> = []
    gateway.subscribe(created.id, (task) => {
      seen.push(task)
    })

    await storage.put('Задачи/Задача.md', taskFile({ id: created.id, title: 'Задача', focus: 'Правка руками' }))

    expect(seen).toHaveLength(1)
    expect(seen[0]?.focus).toBe('Правка руками')
  })

  it('две операции одновременно: в индексе финальное состояние файла и одно уведомление', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const seen: Array<Task | null> = []
    gateway.subscribe(created.id, task => seen.push(task))

    await Promise.all([
      gateway.createNote(created.id, 'Первая заметка'),
      gateway.createNote(created.id, 'Вторая заметка'),
    ])

    const doc = await gateway.getTask(created.id)
    expect(doc.notes.map(note => note.text)).toEqual(['Первая заметка', 'Вторая заметка'])
    expect(seen).toHaveLength(1)
    expect(seen[0]?.notes.map(note => note.text)).toEqual(['Первая заметка', 'Вторая заметка'])
  })

  it('отставшее чтение не откатывает индекс: финал и уведомления — как в файле', async () => {
    // Хранилище с отложенными чтениями: тест держит снимок и отпускает его,
    // когда другая операция уже записала и проиндексировала финальный текст.
    const files = new Map<string, string>()
    const heldReads: Array<{ text: string | null, release: (text: string | null) => void }> = []
    let holdNextRead = false
    const { promise: readHeld, resolve: firstReadHeld } = Promise.withResolvers<void>()
    const storage: TaskStorage = {
      read: async (path) => {
        const text = files.get(path) ?? null
        if (holdNextRead) {
          holdNextRead = false
          const { promise, resolve } = Promise.withResolvers<string | null>()
          heldReads.push({ text, release: resolve })
          firstReadHeld()
          return promise
        }
        return text
      },
      process: async (path, rewrite) => {
        const source = files.get(path)
        if (source === undefined) {
          throw new Error(`vault: process: файл не найден — ${path}`)
        }
        const next = rewrite(source)
        files.set(path, next)
        return next
      },
      create: async (path, source) => {
        if (files.has(path)) {
          throw new Error(`vault: create: файл уже существует — ${path}`)
        }
        files.set(path, source)
      },
      rename: async (path, newPath) => {
        const source = files.get(path)
        if (source === undefined) {
          throw new Error(`vault: rename: файл не найден — ${path}`)
        }
        files.delete(path)
        files.set(newPath, source)
      },
      listMarkdownFiles: () => [...files.keys()].filter(path => path.endsWith('.md')),
      cachedFrontmatter: () => ({ resolved: false }),
      resolveLink: () => null,
      subscribe: () => () => {},
    }
    let issuedIds = 0
    const nextIssuedId = () => {
      issuedIds += 1
      return testId(issuedIds)
    }
    const gateway = await createTaskGateway({
      storage,
      now: () => T0,
      nextId: nextIssuedId,
      getTasksFolder: () => 'Задачи',
    })
    const created = await gateway.createTask({ title: 'Задача' })

    const seen: Array<Task | null> = []
    gateway.subscribe(created.id, task => seen.push(task))

    // Первая операция замирает на чтении; вторая успевает записать свежий
    // текст. Как бы потом ни доезжали чтения, индекс обязан показать финал.
    holdNextRead = true
    const first = gateway.createNote(created.id, 'Первая заметка')
    await readHeld
    holdNextRead = true
    const second = gateway.createNote(created.id, 'Вторая заметка')
    for (let i = 0; i < 10; i++) {
      await Promise.resolve()
    }

    if (heldReads.length === 2) {
      // Чтения разошлись: свежее завершается первым, устаревшее — последним.
      heldReads[1]!.release(heldReads[1]!.text)
      await second
      heldReads[0]!.release(heldReads[0]!.text)
      await first
    }
    else {
      // Очередь одного пути держит порядок чтений: отпускаем снимки по мере
      // чтений, второе чтение снимает уже финальный текст файла.
      heldReads[0]!.release(heldReads[0]!.text)
      await first
      for (const held of heldReads.splice(0)) {
        held.release(held.text)
      }
      await second
    }

    expect((await gateway.getTask(created.id)).notes.map(note => note.text)).toEqual(['Первая заметка', 'Вторая заметка'])
    expect(seen.at(-1)?.notes.map(note => note.text)).toEqual(['Первая заметка', 'Вторая заметка'])
    expect(seen.filter(task => task !== null).map(task => task.notes.length)).toEqual([1, 2])
  })

  it('переименование файла доносит документ с новым названием', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Старое' })

    const seen: Array<Task | null> = []
    gateway.subscribe(created.id, (task) => {
      seen.push(task)
    })

    await storage.rename('Задачи/Старое.md', 'Задачи/Новое.md')

    expect(seen).toHaveLength(1)
    expect(seen[0]?.title).toBe('Новое')
  })

  it('сломанный файл и удаление дают null, возврат файла возобновляет документ', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    const seen: Array<Task | null> = []
    gateway.subscribe(created.id, (task) => {
      seen.push(task)
    })

    await storage.put('Задачи/Задача.md', taskFile({ id: created.id, title: 'Задача', status: 'bogus' }))
    await storage.remove('Задачи/Задача.md')
    await storage.put('Задачи/Возвращена.md', taskFile({ id: created.id, title: 'Возвращена' }))

    expect(seen).toEqual([null, null, seen[2]])
    expect(seen[2]?.title).toBe('Возвращена')
  })

  it('отписка снимает callback, подписка на чужой id молчит', async () => {
    const { gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })
    const other = await gateway.createTask({ title: 'Другая' })

    const seen: Array<Task | null> = []
    const unsubscribe = gateway.subscribe(created.id, (task) => {
      seen.push(task)
    })
    unsubscribe()

    await gateway.createStep(created.id, 'Шаг')
    await gateway.createStep(other.id, 'Чужой шаг')

    expect(seen).toEqual([])
  })
})

describe('Шлюз: подписка на перестроение индекса (сводка #14)', () => {
  it('создание файла задачи будит подписчика', async () => {
    const { storage, gateway } = await makeGateway()

    let rebuilt = 0
    gateway.subscribeAll(() => {
      rebuilt += 1
    })

    await storage.put('Задачи/Новая.md', taskFile({ title: 'Новая' }))

    expect(rebuilt).toBeGreaterThan(0)
    expect((await gateway.listTasks({})).total).toBe(1)
  })

  it('правка файла задачи будит подписчика', async () => {
    const { storage, gateway } = await makeGateway()
    await gateway.createTask({ title: 'Задача' })

    let rebuilt = 0
    gateway.subscribeAll(() => {
      rebuilt += 1
    })

    await storage.put('Задачи/Задача.md', taskFile({ title: 'Задача', focus: 'Правка руками' }))

    expect(rebuilt).toBeGreaterThan(0)
    expect((await gateway.getTask((await gateway.listTasks({})).items[0]!.id)).focus).toBe('Правка руками')
  })

  it('удаление файла задачи будит подписчика', async () => {
    const { storage, gateway } = await makeGateway()
    const created = await gateway.createTask({ title: 'Задача' })

    let rebuilt = 0
    gateway.subscribeAll(() => {
      rebuilt += 1
    })

    await storage.remove('Задачи/Задача.md')

    expect(rebuilt).toBeGreaterThan(0)
    expect((await gateway.listTasks({})).total).toBe(0)
    expect(created.id).not.toBe('')
  })

  it('переименование файла задачи будит подписчика', async () => {
    const { storage, gateway } = await makeGateway()
    await gateway.createTask({ title: 'Старое' })

    let rebuilt = 0
    gateway.subscribeAll(() => {
      rebuilt += 1
    })

    await storage.rename('Задачи/Старое.md', 'Задачи/Новое.md')

    expect(rebuilt).toBeGreaterThan(0)
    expect((await gateway.listTasks({})).items[0].title).toBe('Новое')
  })

  it('сломанный файл задачи будит подписчика — сводка показывает блок нарушенных', async () => {
    const { storage, gateway } = await makeGateway()

    let rebuilt = 0
    gateway.subscribeAll(() => {
      rebuilt += 1
    })

    await storage.put('Задачи/Сломан.md', taskFile({ title: 'Сломан' }).replace('id: 01ARZ3NDEKTSV4RRFFQ6G00001\n', ''))

    expect(rebuilt).toBeGreaterThan(0)
    expect(gateway.listBrokenTasks()).toHaveLength(1)
  })

  it('заметка без маркера не будит подписчика', async () => {
    const { storage, gateway } = await makeGateway()

    let rebuilt = 0
    gateway.subscribeAll(() => {
      rebuilt += 1
    })

    await storage.put('Заметки/Просто.md', '# Просто заметка\n\nТекст без маркера.\n')

    expect(rebuilt).toBe(0)
  })

  it('запись через шлюз будит подписчика — список, счётчики и фасеты перезагружаются', async () => {
    const { gateway } = await makeGateway()

    let rebuilt = 0
    gateway.subscribeAll(() => {
      rebuilt += 1
    })

    await gateway.createTask({ title: 'Задача' })

    expect(rebuilt).toBeGreaterThan(0)
    expect((await gateway.getTaskCounts()).active).toBe(1)
  })

  it('отписка снимает вызовы', async () => {
    const { storage, gateway } = await makeGateway()

    let rebuilt = 0
    const unsubscribe = gateway.subscribeAll(() => {
      rebuilt += 1
    })
    unsubscribe()

    await storage.put('Задачи/Новая.md', taskFile({ title: 'Новая' }))

    expect(rebuilt).toBe(0)
  })
})
