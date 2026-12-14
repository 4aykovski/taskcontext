import type { Task } from '@/model'
import type { TaskStorage } from '@/shared/data'
import type { MemoryTaskStorage } from '@/shared/data/memory-storage'
import { describe, expect, it } from 'bun:test'
import { T0, testId } from '@/domain/test-helpers'
import { ConflictError, ValidationError } from '@/model'
import { createTaskGateway } from '@/shared/data'
import { createMemoryTaskStorage } from '@/shared/data/memory-storage'
import { flushMicrotasks } from '@/shared/lib/microtasks.test-helpers'

/**
 * Каждая операция, доступная со страницы задачи, меняет документ одной
 * записью файла (ADR 0009): счётчик атомарных записей хранилища. Ошибки
 * модели — формы для интерфейса: карта полей валидации, коды конфликтов.
 */

/** Обёртка хранилища со счётчиком атомарных записей. */
function countingStorage(base: MemoryTaskStorage): TaskStorage & { writes: () => number, resetWrites: () => void } {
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
    writes: () => writes,
    resetWrites: () => {
      writes = 0
    },
  }
}

/** Стенд: задача в работе с одним открытым шагом и детьми всех разделов. */
async function makeStand() {
  const base = createMemoryTaskStorage()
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

  const task = await gateway.createTask({ title: 'Собрать протокол', focus: 'Поймать регресс' })
  const step = await gateway.createStep(task.id, 'Разобрать наблюдения')
  await gateway.createPlanItem(task.id, 'Прикинуть структуру')
  const note = await gateway.createNote(task.id, 'Первое наблюдение')
  const link = await gateway.createLink(task.id, { url: 'https://example.com/spec' })
  const question = await gateway.createQuestion(task.id, 'Куда писать выводы?')

  return {
    gateway,
    storage,
    task,
    step,
    note,
    link,
    question,
  }
}

describe('операции страницы задачи — одна запись файла на операцию', () => {
  it('детали: только изменившиеся поля одной записью', async () => {
    const { gateway, storage, task } = await makeStand()

    storage.resetWrites()
    await gateway.updateTask(task.id, { category: 'Протокол' })

    expect(storage.writes()).toBe(1)
  })

  it('переходы статуса: завершение и возврат — по одной записи', async () => {
    const { gateway, storage, task } = await makeStand()

    storage.resetWrites()
    await gateway.completeTask(task.id)
    expect(storage.writes()).toBe(1)

    storage.resetWrites()
    await gateway.reopenTask(task.id)
    expect(storage.writes()).toBe(1)
  })

  it('архив: убрать и вернуть — по одной записи', async () => {
    const { gateway, storage, task } = await makeStand()

    storage.resetWrites()
    await gateway.archiveTask(task.id)
    expect(storage.writes()).toBe(1)

    storage.resetWrites()
    await gateway.unarchiveTask(task.id)
    expect(storage.writes()).toBe(1)
  })

  it('цепочка шагов: первый шаг, завершение с названием следующего, отмена, правка — по одной записи', async () => {
    const fresh = await makeStand()

    // Первый шаг во вновь созданной задаче.
    const starter = await fresh.gateway.createTask({ title: 'Пустая' })
    fresh.storage.resetWrites()
    await fresh.gateway.createStep(starter.id, 'Начать')
    expect(fresh.storage.writes()).toBe(1)

    const { gateway, storage, step, task } = fresh

    // Завершение шага и название следующего — одно действие, одна запись.
    storage.resetWrites()
    const advanced = await gateway.advanceStep(task.id, step.id, 'Ответить на вопросы')
    expect(storage.writes()).toBe(1)

    // Отмена завершения возвращает шаг и срезает следующий.
    storage.resetWrites()
    await gateway.undoAdvanceStep(task.id, advanced.done.id)
    expect(storage.writes()).toBe(1)

    // Правка названия текущего шага.
    storage.resetWrites()
    await gateway.updateStep(task.id, advanced.done.id, { title: 'Разобрать наблюдения заново' })
    expect(storage.writes()).toBe(1)

    // Правка описания шага — автосохранение секции шагов.
    storage.resetWrites()
    await gateway.updateStep(task.id, advanced.done.id, { description: 'Порядок из наблюдений' })
    expect(storage.writes()).toBe(1)
  })

  it('план: добавить, изменить, удалить — по одной записи', async () => {
    const { gateway, storage, task } = await makeStand()

    storage.resetWrites()
    const item = await gateway.createPlanItem(task.id, 'Проверить выводы')
    expect(storage.writes()).toBe(1)

    storage.resetWrites()
    await gateway.updatePlanItem(task.id, item.id, 'Проверить выводы дважды')
    expect(storage.writes()).toBe(1)

    // Первым идёт пункт, созданный в стенде задачи.
    const fresh = await gateway.getTask(task.id)
    storage.resetWrites()
    await gateway.deletePlanItem(task.id, fresh.plan[0]!.id)
    expect(storage.writes()).toBe(1)
  })

  it('заметки: добавить, изменить, удалить — по одной записи', async () => {
    const { gateway, storage, note, task } = await makeStand()

    storage.resetWrites()
    await gateway.updateNote(task.id, note.id, 'Первое наблюдение — уточнено')
    expect(storage.writes()).toBe(1)

    const extra = await gateway.createNote(task.id, 'Ещё наблюдение')

    storage.resetWrites()
    await gateway.deleteNote(task.id, extra.id)
    expect(storage.writes()).toBe(1)
  })

  it('ссылки: добавить и удалить — по одной записи', async () => {
    const { gateway, storage, link, task } = await makeStand()

    storage.resetWrites()
    await gateway.deleteLink(task.id, link.id)
    expect(storage.writes()).toBe(1)

    storage.resetWrites()
    await gateway.createLink(task.id, { url: 'https://example.com/roadmap', title: 'План' })
    expect(storage.writes()).toBe(1)
  })

  it('вопросы: открыть, решить, вернуть, удалить — по одной записи', async () => {
    const { gateway, storage, question, task } = await makeStand()

    storage.resetWrites()
    await gateway.resolveQuestion(task.id, question.id)
    expect(storage.writes()).toBe(1)

    storage.resetWrites()
    await gateway.reopenQuestion(task.id, question.id)
    expect(storage.writes()).toBe(1)

    storage.resetWrites()
    await gateway.deleteQuestion(task.id, question.id)
    expect(storage.writes()).toBe(1)
  })
})

describe('ошибки модели — формы для интерфейса страницы', () => {
  it('ValidationError несёт карту полей для показа под полями формы', async () => {
    const { gateway, task } = await makeStand()

    const failure = await gateway.updateTask(task.id, { title: '   ' }).catch((cause: unknown) => cause)

    expect(failure).toBeInstanceOf(ValidationError)
    const fields = (failure as ValidationError).fields
    expect(fields.title?.ru).toContain('название')

    // Карта — имена полей как в бывшем API: форма знает, под каким полем показать.
    expect(Object.keys(fields)).toContain('title')
  })

  it('ConflictError объясняет переход статусом по коду', async () => {
    const { gateway, task } = await makeStand()

    const failure = await gateway.reopenTask(task.id).catch((cause: unknown) => cause)

    expect(failure).toBeInstanceOf(ConflictError)
    expect((failure as ConflictError).code).toBe('task_not_completed')
    expect((failure as ConflictError).text.ru).toContain('завершённую')
  })

  it('конфликт завершения шага: шаг уже завершён в другом месте', async () => {
    const { gateway, step, task } = await makeStand()

    await gateway.advanceStep(task.id, step.id, 'Следующий')

    const failure = await gateway.advanceStep(task.id, step.id, 'Ещё раз').catch((cause: unknown) => cause)

    expect(failure).toBeInstanceOf(ConflictError)
    expect((failure as ConflictError).code).toBe('step_already_completed')
  })

  it('подписка живёт после операции: документ приходит при каждой записи', async () => {
    const { gateway, task } = await makeStand()
    const seen: Array<Task | null> = []

    gateway.subscribe(task.id, doc => seen.push(doc))
    await gateway.updateTask(task.id, { title: 'Протокол собран' })
    await flushMicrotasks()

    expect(seen.at(-1)?.title).toBe('Протокол собран')
  })
})
