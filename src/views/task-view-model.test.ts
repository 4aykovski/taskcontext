import type { WorkspaceLeaf } from 'obsidian'
import type { TaskNavigator } from '@/navigation/navigator'
import type { TaskStorage } from '@/shared/data'
import type { MemoryTaskStorage } from '@/shared/data/memory-storage'
import { afterEach, describe, expect, it } from 'bun:test'
import { T0, testId } from '@/domain/test-helpers'
import { matchHotkey } from '@/modules/hotkeys/hotkey-matcher'
import { registeredHotkeyCommands } from '@/modules/hotkeys/registry'
import { BrokenTaskError, createTaskGateway } from '@/shared/data'
import { createMemoryTaskStorage } from '@/shared/data/memory-storage'
import { flushMicrotasks } from '@/shared/lib/microtasks.test-helpers'
import { TaskViewModel } from './task-view-model'
import { VIEW_TYPE_TASK } from './view-types'

/**
 * Состояние вида задачи без DOM: подписка на шлюз, ветвление «документ /
 * не найдена / структура нарушена», хоткей. Шлюз настоящий — над
 * хранилищем в памяти, как в тестах шлюза.
 */

/** Файл задачи: минимальный канонический документ по ADR 0009. */
function taskFile(overrides: { id?: string, title?: string, status?: string, body?: string }): string {
  const o = { id: '01ARZ3NDEKTSV4RRFFQ6G00001', title: 'Дизайн интерфейса', status: 'active', body: '', ...overrides }

  return `${[
    '---',
    'taskcontext: task',
    `id: ${o.id}`,
    `status: ${o.status}`,
    `created: ${T0}`,
    `updated: ${T0}`,
    'completed: ',
    'archived: ',
    '---',
    '',
    `# ${o.title}`,
    '',
    '## Focus',
    '',
    'Собрать протокол проверки',
    '',
    o.body,
  ].join('\n')}\n`
}

/** Хранилище со счётчиком атомарных записей и крючками внешних правок: вид не должен писать. */
function countingStorage(base: MemoryTaskStorage): TaskStorage & { put: MemoryTaskStorage['put'], remove: MemoryTaskStorage['remove'], writes: () => number } {
  let writes = 0

  return {
    read: path => base.read(path),
    process: (path, rewrite) => {
      writes += 1
      return base.process(path, rewrite)
    },
    create: (path, source) => base.create(path, source),
    rename: (path, newPath) => base.rename(path, newPath),
    listMarkdownFiles: () => base.listMarkdownFiles(),
    cachedFrontmatter: path => base.cachedFrontmatter(path),
    resolveLink: (linkpath, sourcePath) => base.resolveLink(linkpath, sourcePath),
    subscribe: handlers => base.subscribe(handlers),
    // Крючки тестов хранилища: внешние правки и удаление руками.
    put: (path, source) => base.put(path, source),
    remove: path => base.remove(path),
    writes: () => writes,
  }
}

/** Стенды текущего теста: afterEach снимает их подписки и команды реестра. */
const stands: Array<{ model: TaskViewModel }> = []

afterEach(() => {
  for (const stand of stands.splice(0))
    stand.model.dispose()
})

/** Стенд: шлюз над памятью, счётчик записей и модель вида. */
async function makeStand(options: { files?: Record<string, string> } = {}) {
  const base = createMemoryTaskStorage({ files: options.files })
  const storage = countingStorage(base)
  let tick = 0

  const gateway = await createTaskGateway({
    storage,
    now: () => new Date(Date.parse(T0) + tick * 3_600_000).toISOString(),
    nextId: () => {
      tick += 1
      return testId(tick + 2)
    },
    getTasksFolder: () => 'Задачи',
  })

  const navigator: TaskNavigator = {
    openTask: () => {},
    openTaskFile: () => {},
    openSummary: () => {},
    openMarkdown: () => {},
    openNewTask: () => {},
    openLocalGraph: () => {},
    openGlobalGraph: () => {},
  }

  const model = new TaskViewModel({
    gateway,
    navigator,
    leaf: { getViewState: () => ({ type: VIEW_TYPE_TASK, state: {} }) } as unknown as WorkspaceLeaf,
    isActive: () => false,
  })

  stands.push({ model })

  return { gateway, storage, model }
}

/** Ждёт догрузку индекса и подписки после правки хранилища. */
async function settle(): Promise<void> {
  await flushMicrotasks()
  await flushMicrotasks()
}

const TASK_PATH = 'Задачи/Дизайн интерфейса.md'
const TASK_ID = '01ARZ3NDEKTSV4RRFFQ6G00001'

describe('вид задачи: документ и состояния', () => {
  it('чистая задача: refresh определяет id по пути и показывает документ', async () => {
    const { model } = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })

    await model.setPath(TASK_PATH)

    expect(model.taskId.value).toBe(TASK_ID)
    expect(model.task.value?.title).toBe('Дизайн интерфейса')
    expect(model.notFound.value).toBe(false)
    expect(model.broken.value).toBeNull()
    expect(model.loading.value).toBe(false)
  })

  it('путь без задачи и без читаемого id — «не найдена», скелет снят', async () => {
    const { model } = await makeStand({ files: { 'Задачи/Заметка.md': '# Просто заметка\n' } })

    await model.setPath('Задачи/Заметка.md')

    expect(model.taskId.value).toBe('')
    expect(model.notFound.value).toBe(true)
    expect(model.task.value).toBeNull()
    // Терминальное состояние: скелет «Загружаем задачу…» не остаётся навсегда.
    expect(model.loading.value).toBe(false)
  })

  it('нарушенный файл с читаемым id: refresh отдаёт перечень проблем, документ пуст', async () => {
    const { model } = await makeStand({
      files: {
        [TASK_PATH]: taskFile({ body: '## Steps\n\n- [ ] Шаг без времени начала\n' }),
      },
    })

    await model.setPath(TASK_PATH)

    expect(model.broken.value).not.toBeNull()
    expect(model.broken.value?.id).toBe(TASK_ID)
    expect(model.broken.value?.problems.length).toBeGreaterThan(0)
    expect(model.task.value).toBeNull()
    expect(model.notFound.value).toBe(false)
  })

  it('нарушенный файл без читаемого id: проблемы приходят из нарушенной записи индекса', async () => {
    const { model } = await makeStand({
      files: { [TASK_PATH]: taskFile({ body: '## Steps\n\n- [ ] Шаг без времени начала\n' }).replace(`id: ${TASK_ID}\n`, 'id: НЕ-ULID\n') },
    })

    await model.setPath(TASK_PATH)

    // Сломанный файл помнит прочитанный id — по нему он отличается от других.
    expect(model.taskId.value).toBe('НЕ-ULID')
    expect(model.broken.value).not.toBeNull()
    expect(model.broken.value?.id).toBe('НЕ-ULID')
    expect(model.broken.value?.problems.length).toBeGreaterThan(0)
    expect(model.task.value).toBeNull()
    expect(model.notFound.value).toBe(false)
    // Терминальное состояние: скелет не остаётся навсегда.
    expect(model.loading.value).toBe(false)
  })

  it('починка нарушенного файла руками оживляет вид: подписка будит по прочитанному id', async () => {
    const stand = await makeStand({
      files: { [TASK_PATH]: taskFile({ body: '## Steps\n\n- [ ] Шаг без времени начала\n' }).replace(`id: ${TASK_ID}\n`, 'id: НЕ-ULID\n') },
    })
    const { model, storage } = stand

    await model.setPath(TASK_PATH)
    expect(model.broken.value).not.toBeNull()

    await storage.put(TASK_PATH, taskFile({}))
    await settle()

    expect(model.broken.value).toBeNull()
    expect(model.task.value?.title).toBe('Дизайн интерфейса')
  })

  it('вид не пишет в файл: refresh и подписка обходятся без записей', async () => {
    const { storage, model } = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })

    await model.setPath(TASK_PATH)
    await settle()

    expect(storage.writes()).toBe(0)
  })
})

describe('вид задачи: подписка на шлюз', () => {
  it('запись шлюза обновляет документ без пересборки вкладки', async () => {
    const { gateway, model } = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })

    await model.setPath(TASK_PATH)
    await gateway.updateTask(TASK_ID, { title: 'Дизайн интерфейса v2' })
    await settle()

    expect(model.task.value?.title).toBe('Дизайн интерфейса v2')
  })

  it('правка файла руками в «Как markdown» приходит той же подпиской', async () => {
    const stand = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })
    const { model } = stand

    await model.setPath(TASK_PATH)

    await stand.storage.process(TASK_PATH, source => source.replace('Собрать протокол проверки', 'Протокол готов'))
    await settle()

    expect(model.task.value?.focus).toBe('Протокол готов')
  })

  it('файл удалён: подписка зовёт с null и вид показывает «не найдена»', async () => {
    const stand = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })
    const { model, storage } = stand

    await model.setPath(TASK_PATH)
    expect(model.task.value).not.toBeNull()

    await storage.remove(TASK_PATH)
    await settle()

    expect(model.task.value).toBeNull()
    expect(model.notFound.value).toBe(true)
    // Терминальное состояние: скелет не остаётся навсегда.
    expect(model.loading.value).toBe(false)
  })

  it('файл сломали руками: вид переходит в «структура нарушена», операции не пишут', async () => {
    const stand = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })
    const { model, storage, gateway } = stand

    await model.setPath(TASK_PATH)
    const before = storage.writes()

    await storage.put(TASK_PATH, taskFile({ body: '## Steps\n\n- [ ] Шаг без времени начала\n' }))
    await settle()

    expect(model.broken.value).toBeInstanceOf(BrokenTaskError)
    expect(model.task.value).toBeNull()
    expect(storage.writes()).toBe(before)
    // Терминальное состояние: скелет не остаётся навсегда.
    expect(model.loading.value).toBe(false)

    // Операция шлюза в нарушенную задачу отклоняется — интерфейсу нечего звать.
    await expect(gateway.advanceStep(TASK_ID, 'x', 'y')).rejects.toBeInstanceOf(BrokenTaskError)
  })

  it('файл сломали до нечитаемого id: «структура нарушена» по пути, скелет снят', async () => {
    const broken = '---\ntaskcontext: task\nstatus: active\ncreated: x\nupdated: y\n---\n## Focus\n\ntext\n'
    const stand = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })
    const { model, storage } = stand

    await model.setPath(TASK_PATH)
    expect(model.task.value).not.toBeNull()

    await storage.put(TASK_PATH, broken)
    await settle()

    expect(model.taskId.value).toBe('')
    expect(model.broken.value).not.toBeNull()
    expect(model.task.value).toBeNull()
    // Терминальное состояние: скелет не остаётся навсегда.
    expect(model.loading.value).toBe(false)
  })

  it('переименование файла: путь вида обновляется, документ следует за id', async () => {
    const stand = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })
    const { model, storage } = stand

    await model.setPath(TASK_PATH)

    await storage.rename(TASK_PATH, 'Задачи/Дизайн v2.md')
    await settle()
    await model.setPath('Задачи/Дизайн v2.md')

    expect(model.task.value?.title).toBe('Дизайн v2')
    expect(model.taskId.value).toBe(TASK_ID)
    expect(model.broken.value).toBeNull()
  })

  it('dispose снимает подписку: записи шлюза документ вида больше не будят', async () => {
    const { gateway, model } = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })

    await model.setPath(TASK_PATH)
    model.dispose()

    await gateway.updateTask(TASK_ID, { title: 'Уже не видно' })
    await settle()

    expect(model.task.value?.title).toBe('Дизайн интерфейса')
    expect(model.taskId.value).toBe('')
  })
})

describe('вид задачи: заголовок вкладки и хоткей', () => {
  it('displayTitle — название задачи, без документа — имя файла', async () => {
    const { model } = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })

    model.filePath.value = TASK_PATH
    expect(model.displayTitle()).toBe('Дизайн интерфейса')

    await model.setPath(TASK_PATH)
    expect(model.displayTitle()).toBe('Дизайн интерфейса')
  })

  it('displayTitle без расширения и папки', async () => {
    const { model } = await makeStand()

    model.filePath.value = 'Заметки/Черновик.md'
    expect(model.displayTitle()).toBe('Черновик')
  })

  it('setActive(true) регистрирует команду вида: Ctrl/⌘+Enter совпадает только в виде задачи', async () => {
    const { model } = await makeStand()

    model.setActive(true)
    expect(registeredHotkeyCommands()).toHaveLength(1)

    const command = registeredHotkeyCommands()[0]!
    const event = { code: 'Enter', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, repeat: false }

    expect(matchHotkey(event, { editableFocus: false, viewType: VIEW_TYPE_TASK }, registeredHotkeyCommands())).toBe(command)
    expect(matchHotkey(event, { editableFocus: false, viewType: 'taskcontext-summary' }, registeredHotkeyCommands())).toBeNull()
    expect(matchHotkey(event, { editableFocus: true, viewType: VIEW_TYPE_TASK }, registeredHotkeyCommands())).toBeNull()

    model.setActive(false)
    expect(registeredHotkeyCommands()).toHaveLength(0)
  })

  it('команда зовёт действие страницы и молчит без него', async () => {
    const { model } = await makeStand()
    let runs = 0

    model.setActive(true)
    model.host().setNextStepRunner(() => {
      runs += 1
    })

    const command = registeredHotkeyCommands()[0]!
    command.run({} as never, { code: 'Enter', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, repeat: false })
    expect(runs).toBe(1)

    model.host().setNextStepRunner(null)
    command.run({} as never, { code: 'Enter', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, repeat: false })
    expect(runs).toBe(1)

    model.dispose()
  })

  it('повторная активация не плодит команд, dispose снимает', async () => {
    const { model } = await makeStand()

    model.setActive(true)
    model.setActive(true)
    expect(registeredHotkeyCommands()).toHaveLength(1)

    model.dispose()
    expect(registeredHotkeyCommands()).toHaveLength(0)
  })
})

describe('вид задачи: разовый фокус первого шага', () => {
  it('запрос из состояния вида: при первом приходе документа зовёт бегунок и съедается', async () => {
    const { gateway, model } = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })
    let runs = 0
    model.host().setFirstStepFocusRunner(() => {
      runs += 1
    })

    model.requestFocusFirstStep()
    await model.setPath(TASK_PATH)

    expect(runs).toBe(1)

    // Документ приходит снова по подписке (правка в «Как markdown») —
    // запрос уже исполнен: фокус не повторяется.
    await gateway.updateTask(TASK_ID, { title: 'Дизайн интерфейса v2' })
    await settle()

    expect(runs).toBe(1)
  })

  it('без запроса фокуса первый приход документа бегунок не зовёт', async () => {
    const { model } = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })
    let runs = 0
    model.host().setFirstStepFocusRunner(() => {
      runs += 1
    })

    await model.setPath(TASK_PATH)

    expect(runs).toBe(0)
  })

  it('dispose снимает бегунок фокуса: поздний документ его не зовёт', async () => {
    const { model, storage } = await makeStand({ files: { [TASK_PATH]: taskFile({}) } })
    let runs = 0
    model.host().setFirstStepFocusRunner(() => {
      runs += 1
    })

    model.requestFocusFirstStep()
    model.dispose()

    await storage.put(TASK_PATH, taskFile({ title: 'После dispose' }))
    await settle()

    expect(runs).toBe(0)
  })
})
