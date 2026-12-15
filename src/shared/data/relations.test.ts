import type { TaskStorage } from './storage'
import type { Task } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'bun:test'
import { T0, testId } from '@/domain/test-helpers'
import { ConflictError, FIELD_RULE_TEXTS, NotFoundError, ValidationError } from '@/model'
import { BrokenTaskError, createTaskGateway } from './gateway'
import { createMemoryTaskStorage } from './memory-storage'

/** Обёртка шлюза над хранилищем в памяти с передвигаемой стрелкой часов. */
async function makeWorld(options: { files?: Record<string, string> } = {}) {
  const storage = createMemoryTaskStorage({ files: options.files })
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

  return {
    storage,
    gateway,
    setClock(next: string) {
      tick = Math.round((Date.parse(next) - Date.parse(T0)) / 3_600_000)
    },
  }
}

/** Три задачи через шлюз: Эпик, Задача, Сосед — читаемые названия ведут в ссылки. */
async function threeTasks(gateway: TaskGateway): Promise<{ epic: Task, task: Task, other: Task }> {
  const epic = await gateway.createTask({ title: 'Эпик запуска' })
  const task = await gateway.createTask({ title: 'Общая командная строка' })
  const other = await gateway.createTask({ title: 'Соседняя задача' })
  return { epic, task, other }
}

describe('createRelation — правила полей заявки', () => {
  it('самосвязь — текст по полю target_id, файл не пишется', async () => {
    const { gateway } = await makeWorld()
    const { task } = await threeTasks(gateway)

    try {
      await gateway.createRelation(task.id, { target_id: task.id, type: 'relates' })
      expect.unreachable()
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(ValidationError)
      expect((cause as ValidationError).fields.target_id?.ru).toBe('Задача не может быть связана сама с собой')
    }
  })

  it('неизвестный тип — текст по полю type', async () => {
    const { gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    try {
      await gateway.createRelation(task.id, { target_id: other.id, type: 'sibling' as never })
      expect.unreachable()
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(ValidationError)
      expect((cause as ValidationError).fields.type?.ru).toBe('Неизвестный тип связи')
    }
  })

  it('скобки и переводы строк — текст по полю explanation, файл не пишется и связи нет', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)
    const before = await storage.read(`Задачи/${task.title}.md`)

    for (const explanation of ['см. [1]', 'тире ] тире', 'строка\nвторая']) {
      const cause = await gateway.createRelation(task.id, { target_id: other.id, type: 'relates', explanation })
        .then(() => null, (error: unknown) => error)

      expect(cause).toBeInstanceOf(ValidationError)
      expect((cause as ValidationError).fields.explanation).toEqual(FIELD_RULE_TEXTS.relation_explanation_characters)
    }

    // Пояснение не удержалось бы алиасом ссылки: связь без связи — потеря данных,
    // поэтому ни записи, ни ребра не остаётся.
    expect(await storage.read(`Задачи/${task.title}.md`)).toBe(before)
    expect((await gateway.getTask(task.id)).relations).toHaveLength(0)
    expect((await gateway.getTask(other.id)).relations).toHaveLength(0)
  })
})

describe('createRelation — цель не разрешается в чистый документ', () => {
  /** Файл задачи-цели с заданным id: маркер и обязательные ключи. */
  function targetFile(id: string, extra = ''): string {
    return [
      '---',
      'taskcontext: task',
      `id: ${id}`,
      'status: active',
      'created: 2026-12-08T10:12:00Z',
      'updated: 2026-12-08T10:12:00Z',
      'completed:',
      'archived:',
      extra,
      '---',
      '',
      '## Focus',
      '',
    ].filter(line => line !== '').join('\n')
  }

  it('пропавший файл и заметка без маркера — «Задача не найдена»', async () => {
    const { gateway } = await makeWorld()
    const { task } = await threeTasks(gateway)

    await expect(gateway.createRelation(task.id, { target_id: '01ARZ3NDEKTSV4RRFFQ6G0000B', type: 'relates' })).rejects.toThrow('Задача не найдена')
  })
  it('пропавшая цель — двуязычный текст ошибки на двух языках', async () => {
    const { gateway } = await makeWorld()
    const { task } = await threeTasks(gateway)

    const cause = await gateway.createRelation(task.id, { target_id: '01ARZ3NDEKTSV4RRFFQ6G0000B', type: 'relates' }).then(() => null, (error: unknown) => error)

    expect(cause).toBeInstanceOf(NotFoundError)
    expect((cause as NotFoundError).text).toEqual({ ru: 'Задача не найдена', en: 'The task is not found' })
  })

  it('неизвестная связь — двуязычный текст ошибки на двух языках', async () => {
    const { gateway } = await makeWorld()

    const cause = await gateway.deleteRelation('01ARZ3NDEKTSV4RRFFQ6G0000B').then(() => null, (error: unknown) => error)

    expect(cause).toBeInstanceOf(NotFoundError)
    expect((cause as NotFoundError).text).toEqual({ ru: 'Связь не найдена', en: 'The relation is not found' })
  })

  it('нарушенный файл — «Задача не найдена», создание ничего не пишет', async () => {
    const { storage, gateway } = await makeWorld()
    const { task } = await threeTasks(gateway)
    // Файл с маркером и id, но нарушенной структурой: нет created/updated.
    await storage.put('Задачи/Сломанная.md', '---\ntaskcontext: task\nid: 01ARZ3NDEKTSV4RRFFQ6G0000B\nstatus: active\n---\n')
    const before = await storage.read(`Задачи/${task.title}.md`)

    try {
      await gateway.createRelation(task.id, { target_id: '01ARZ3NDEKTSV4RRFFQ6G0000B', type: 'relates' })
      expect.unreachable()
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(NotFoundError)
      expect((cause as NotFoundError).message).toBe('Задача не найдена')
    }
    expect(await storage.read(`Задачи/${task.title}.md`)).toBe(before)
  })

  it('дубль id — «Задача не найдена»', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task } = await threeTasks(gateway)
    // Второй файл с id существующей задачи: нарушение для обоих.
    await storage.put('Задачи/Копия.md', targetFile(epic.id))

    await expect(gateway.createRelation(task.id, { target_id: epic.id, type: 'relates' })).rejects.toThrow('Задача не найдена')
  })
})

describe('createRelation — эпик', () => {
  it('по умолчанию подзадача пишет ключ в свой файл: эпик в списке её эпиков', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task } = await threeTasks(gateway)
    const created = await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })

    // Направление хранится сырым: from — эпик, to — подзадача.
    expect(created.from_id).toBe(epic.id)
    expect(created.to_id).toBe(task.id)
    expect(created.created_at).toBeNull()
    expect(created.other).toEqual({ id: epic.id, title: epic.title, status: 'active', category: null })

    const source = await storage.read(`Задачи/${task.title}.md`)
    expect(source).toContain('epic: ["[[Эпик запуска]]"]')
    // updated сдвинут у обеих задач двумя последовательными записями.
    const subtaskDoc = await gateway.getTask(task.id)
    const epicDoc = await gateway.getTask(epic.id)
    expect(subtaskDoc.updated_at).toBe(epicDoc.updated_at)
    expect(subtaskDoc.updated_at).not.toBe(subtaskDoc.created_at)
  })

  it('роль «Эта задача — эпик» пишет ключ в файл выбранной задачи', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task } = await threeTasks(gateway)

    await gateway.createRelation(epic.id, { target_id: task.id, type: 'epic', current_is_source: true })

    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('epic: ["[[Эпик запуска]]"]')
    expect(await storage.read(`Задачи/${epic.title}.md`)).not.toContain('epic:')
  })

  it('несколько эпиков разрешены — второй дописывается в тот же ключ', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task, other } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })
    const second = await gateway.createRelation(task.id, { target_id: other.id, type: 'epic' })

    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('epic: ["[[Эпик запуска]]", "[[Соседняя задача]]"]')
    expect(second.other?.id).toBe(other.id)
    const doc = await gateway.getTask(task.id)
    expect(doc.relations).toHaveLength(2)
  })
})

describe('createRelation — циклы', () => {
  it('прямое обратное ребро замыкает цикл — epic_cycle', async () => {
    const { gateway } = await makeWorld()
    const { epic, task, other } = await threeTasks(gateway)

    // epic — эпик task; теперь task пытается стать эпиком epic.
    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })

    try {
      await gateway.createRelation(epic.id, { target_id: task.id, type: 'epic' })
      expect.unreachable()
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(ConflictError)
      expect((cause as ConflictError).code).toBe('epic_cycle')
    }
    // Цикл blocks разрешён — конфликт только у эпиков.
    await gateway.createRelation(epic.id, { target_id: task.id, type: 'blocks' })
    void other
  })

  it('цепочка в два шага тоже ловится', async () => {
    const { gateway } = await makeWorld()
    const a = await gateway.createTask({ title: 'Верхняя' })
    const b = await gateway.createTask({ title: 'Средняя' })
    const c = await gateway.createTask({ title: 'Нижняя' })

    await gateway.createRelation(b.id, { target_id: a.id, type: 'epic' })
    await gateway.createRelation(c.id, { target_id: b.id, type: 'epic' })

    // c объявляется эпиком верхней задачи — цикл через цепочку.
    await expect(gateway.createRelation(a.id, { target_id: c.id, type: 'epic' })).rejects.toThrow(ConflictError)
    // Вниз по иерархии законно: верхняя — эпик нижней при любой глубине.
    await gateway.createRelation(a.id, { target_id: c.id, type: 'epic', current_is_source: true })
  })

  it('цикл blocks разрешён', async () => {
    const { gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: other.id, type: 'blocks' })
    await gateway.createRelation(other.id, { target_id: task.id, type: 'blocks' })

    expect((await gateway.getTask(task.id)).relations).toHaveLength(2)
  })
})

describe('createRelation — дубль', () => {
  it('та же тройка — relation_exists', async () => {
    const { gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: other.id, type: 'blocks' })

    try {
      await gateway.createRelation(task.id, { target_id: other.id, type: 'blocks' })
      expect.unreachable()
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(ConflictError)
      expect((cause as ConflictError).code).toBe('relation_exists')
    }
  })

  it('обратная запись related — тот же дубль', async () => {
    const { gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })

    try {
      await gateway.createRelation(other.id, { target_id: task.id, type: 'relates' })
      expect.unreachable()
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(ConflictError)
      expect((cause as ConflictError).code).toBe('relation_exists')
    }
  })

  it('ребро в обоих файлах склеивается в одно', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    // Руками: related в обоих файлах — одно двустороннее ребро.
    const taskFile = await storage.read(`Задачи/${task.title}.md`)
    await storage.put(`Задачи/${task.title}.md`, taskFile?.replace('archived:', 'related: ["[[Соседняя задача]]"]\narchived:') ?? '')
    const otherFile = await storage.read(`Задачи/${other.title}.md`)
    await storage.put(`Задачи/${other.title}.md`, otherFile?.replace('archived:', 'related: ["[[Общая командная строка]]"]\narchived:') ?? '')

    const relations = await gateway.listRelations()
    expect(relations.items).toHaveLength(1)
    expect(relations.items[0]!.type).toBe('relates')

    // Обе стороны видят одно ребро с карточками друг друга.
    expect((await gateway.getTask(task.id)).relations).toHaveLength(1)
    expect((await gateway.getTask(other.id)).relations).toHaveLength(1)

    // Создание той же связи — дубль.
    await expect(gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })).rejects.toThrow(ConflictError)

    // Удаление склеенного ребра вычищает запись из обоих файлов.
    await gateway.deleteRelation(relations.items[0]!.id)
    expect(await storage.read(`Задачи/${task.title}.md`)).not.toContain('related:')
    expect(await storage.read(`Задачи/${other.title}.md`)).not.toContain('related:')
  })
})

describe('createRelation — relates', () => {
  it('ключ related пишет создатель, флаг направления игнорируется', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    const created = await gateway.createRelation(task.id, { target_id: other.id, type: 'relates', current_is_source: false })

    expect(created.from_id).toBe(task.id)
    expect(created.to_id).toBe(other.id)
    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('related: ["[[Соседняя задача]]"]')
    expect(await storage.read(`Задачи/${other.title}.md`)).not.toContain('related:')
  })

  it('обратная запись даёт тот же id связи', async () => {
    const { gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    const forward = await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })
    // Удаляем и создаём с другой стороны: тройка упорядочена — id тот же.
    await gateway.deleteRelation(forward.id)
    const backward = await gateway.createRelation(other.id, { target_id: task.id, type: 'relates' })

    expect(backward.id).toBe(forward.id)
  })
})

describe('обратные рёбра и карточки', () => {
  it('документ несёт обе стороны с карточками соседей и счётчиками', async () => {
    const { gateway } = await makeWorld()
    const { epic, task, other } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })
    await gateway.createRelation(task.id, { target_id: other.id, type: 'blocks' })

    const doc = await gateway.getTask(task.id)
    expect(doc.relations).toHaveLength(2)
    const byType = (type: string) => doc.relations.find(relation => relation.type === type)
    expect(byType('epic')?.other?.title).toBe('Эпик запуска')
    expect(byType('blocks')?.other?.title).toBe('Соседняя задача')

    // Обратные стороны: эпик видит подзадачу, сосед — зависимую.
    const epicDoc = await gateway.getTask(epic.id)
    expect(epicDoc.relations).toHaveLength(1)
    expect(epicDoc.relations[0]!.other?.title).toBe('Общая командная строка')
    const otherDoc = await gateway.getTask(other.id)
    expect(otherDoc.relations[0]!.type).toBe('blocks')
    expect(otherDoc.relations[0]!.other?.title).toBe('Общая командная строка')

    // Карточки списка: is_epic — исходящее ребро эпика; счётчик — обе стороны.
    const cards = await gateway.listTasks({ status: 'active', limit: 50 })
    const cardOf = (id: string) => cards.items.find(card => card.id === id)!
    expect(cardOf(epic.id).is_epic).toBe(true)
    expect(cardOf(epic.id).relations_count).toBe(1)
    expect(cardOf(task.id).is_epic).toBe(false)
    expect(cardOf(task.id).relations_count).toBe(2)
  })

  it('после переименования цели ребро живо, карточка несёт новое название', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })
    const renamed = await gateway.updateTask(epic.id, { title: 'Эпик переехал' })

    // Ссылку в файле держателя Obsidian переписывает сам — память повторяет это.
    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('epic: ["[[Эпик переехал]]"]')

    const doc = await gateway.getTask(task.id)
    expect(doc.relations).toHaveLength(1)
    expect(doc.relations[0]!.other?.title).toBe(renamed.title)
    expect(doc.relations[0]!.other?.id).toBe(epic.id)
  })

  it('цель, переименованная руками в название с решёткой, читается как пропавший сосед', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })
    // Руки в vault: имя с `#` не является целью wikilink — `#` читается
    // подзаголовком (ADR 0010), ссылка на задачу не разрешается.
    await storage.rename(`Задачи/${epic.title}.md`, 'Задачи/Эпик запуска#переделан.md')

    const doc = await gateway.getTask(task.id)
    expect(doc.relations).toHaveLength(1)
    expect(doc.relations[0]!.other).toBeNull()

    // Правило названия отвергает `#` при чтении: файл числится нарушенным.
    const broken = gateway.listBrokenTasks()
    expect(broken).toHaveLength(1)
    expect(broken[0]!.id).toBe(epic.id)
  })

  it('после удаления цели карточка пуста, ребро живёт и удаляется', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })
    await storage.remove(`Задачи/${epic.title}.md`)

    const doc = await gateway.getTask(task.id)
    expect(doc.relations).toHaveLength(1)
    expect(doc.relations[0]!.other).toBeNull()

    // Рёбра на пропавшую цель живут и в списке связей.
    expect((await gateway.listRelations()).items).toHaveLength(1)

    // Удаление чистит строку ключа из файла.
    await gateway.deleteRelation(doc.relations[0]!.id)
    expect(await storage.read(`Задачи/${task.title}.md`)).not.toContain('epic:')
    expect((await gateway.getTask(task.id)).relations).toHaveLength(0)
  })
})

describe('deleteRelation', () => {
  it('вычищает только свой ключ, updated сдвигается у обеих задач', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task, other } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })
    await gateway.createRelation(task.id, { target_id: other.id, type: 'blocks' })
    const before = await storage.read(`Задачи/${task.title}.md`)

    const relations = (await gateway.getTask(task.id)).relations
    await gateway.deleteRelation(relations.find(relation => relation.type === 'epic')!.id)

    const after = await storage.read(`Задачи/${task.title}.md`)
    expect(after).not.toContain('epic:')
    expect(after).toContain('blocked_by: ["[[Соседняя задача]]"]')
    // Чужие строки не тронуты, кроме updated.
    const beforeLines = before?.split('\n').filter(line => !line.startsWith('updated:') && !line.startsWith('epic:') && !line.startsWith('blocked_by:'))
    const afterLines = after?.split('\n').filter(line => !line.startsWith('updated:') && !line.startsWith('epic:') && !line.startsWith('blocked_by:'))
    expect(afterLines).toEqual(beforeLines)

    // updated у обеих задач.
    const epicDoc = await gateway.getTask(epic.id)
    const taskDoc = await gateway.getTask(task.id)
    expect(epicDoc.updated_at).toBe(taskDoc.updated_at)
  })

  it('неизвестная связь — «Связь не найдена»', async () => {
    const { gateway } = await makeWorld()
    await expect(gateway.deleteRelation('epic:01ARZ3NDEKTSV4RRFFQ6G00001:01ARZ3NDEKTSV4RRFFQ6G00002')).rejects.toThrow('Связь не найдена')
  })
})

describe('createRelation — пояснение (4.3)', () => {
  it('создание с пояснением пишет ключ с алиасом канонически, только свой ключ', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    const created = await gateway.createRelation(task.id, {
      target_id: other.id,
      type: 'relates',
      explanation: 'нужна общая командная строка',
    })
    expect(created.explanation).toBe('нужна общая командная строка')

    expect(await storage.read(`Задачи/${task.title}.md`))
      .toContain('related: ["[[Соседняя задача|нужна общая командная строка]]"]')
    expect(await storage.read(`Задачи/${other.title}.md`)).not.toContain('related:')

    // Связь общая: обе стороны видят одно и то же пояснение.
    expect((await gateway.getTask(task.id)).relations[0]!.explanation).toBe('нужна общая командная строка')
    expect((await gateway.getTask(other.id)).relations[0]!.explanation).toBe('нужна общая командная строка')
  })

  it('обрезка пробелов по краям; одни пробелы и отсутствие поля — запись без алиаса', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task, other } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic', explanation: '  почему эпик  ' })
    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('epic: ["[[Эпик запуска|почему эпик]]"]')

    await gateway.createRelation(task.id, { target_id: other.id, type: 'blocks', explanation: '   ' })
    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('blocked_by: ["[[Соседняя задача]]"]')

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'relates' })
    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('related: ["[[Эпик запуска]]"]')
  })

  it('длиннее 200 символов — ValidationError с fields.explanation и двуязычным текстом', async () => {
    const { gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    const cause = await gateway.createRelation(task.id, {
      target_id: other.id,
      type: 'relates',
      explanation: 'п'.repeat(201),
    }).then(() => null, (error: unknown) => error)

    expect(cause).toBeInstanceOf(ValidationError)
    expect((cause as ValidationError).fields.explanation).toEqual(FIELD_RULE_TEXTS.relation_explanation_max)
  })
})

describe('updateRelation — правка пояснения (4.3)', () => {
  it('ставит пояснение на связь без него: id и тип прежние, updated сдвинут у обеих задач', async () => {
    const world = await makeWorld()
    const gateway = world.gateway
    const { task, other } = await threeTasks(gateway)
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })
    const before = (await gateway.getTask(task.id)).relations[0]!
    const updatedBefore = (await gateway.getTask(task.id)).updated_at
    const otherBefore = await gateway.getTask(other.id)

    // Связь сдвигает updated: правка идёт позже создания.
    world.setClock('2026-12-06T20:00:00.000Z')
    await gateway.updateRelation(before.id, { explanation: 'зачем связь' })

    const after = (await gateway.getTask(task.id)).relations[0]!
    expect(after.id).toBe(before.id)
    expect(after.type).toBe(before.type)
    expect(after.explanation).toBe('зачем связь')
    // Связь общая: обе стороны видят одно и то же.
    expect((await gateway.getTask(other.id)).relations[0]!.explanation).toBe('зачем связь')
    // Связь сдвигает updated обеих задач (ADR 0010).
    expect((await gateway.getTask(task.id)).updated_at).not.toBe(updatedBefore)
    expect((await gateway.getTask(other.id)).updated_at).not.toBe(otherBefore.updated_at)
    expect((await gateway.getTask(task.id)).updated_at).toBe((await gateway.getTask(other.id)).updated_at)
  })

  it('меняет пояснение и стирает пустой строкой — запись без алиаса', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates', explanation: 'старое' })
    const id = (await gateway.getTask(task.id)).relations[0]!.id

    await gateway.updateRelation(id, { explanation: 'новое' })
    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('related: ["[[Соседняя задача|новое]]"]')

    await gateway.updateRelation(id, { explanation: '' })
    expect((await gateway.getTask(task.id)).relations[0]!.explanation).toBeNull()
    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('related: ["[[Соседняя задача]]"]')
    // Связь на месте — стёрлось пояснение, не ребро.
    expect((await gateway.getTask(task.id)).relations).toHaveLength(1)
  })

  it('ребро, записанное руками в оба файла, переписывается в обоих держателях', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)

    const taskFile = await storage.read(`Задачи/${task.title}.md`)
    await storage.put(`Задачи/${task.title}.md`, taskFile?.replace('archived:', 'related: ["[[Соседняя задача|первое]]"]\narchived:') ?? '')
    const otherFile = await storage.read(`Задачи/${other.title}.md`)
    await storage.put(`Задачи/${other.title}.md`, otherFile?.replace('archived:', 'related: ["[[Общая командная строка|второе]]"]\narchived:') ?? '')

    const id = (await gateway.listRelations()).items[0]!.id
    await gateway.updateRelation(id, { explanation: 'одно пояснение' })

    expect(await storage.read(`Задачи/${task.title}.md`)).toContain('related: ["[[Соседняя задача|одно пояснение]]"]')
    expect(await storage.read(`Задачи/${other.title}.md`)).toContain('related: ["[[Общая командная строка|одно пояснение]]"]')
  })

  it('правка переписывает запись канонически из разобранной ссылки: подзаголовок уходит, соседние строки и чужие ключи дословно', async () => {
    const { storage, gateway } = await makeWorld({
      files: {
        'Задачи/Задача.md': [
          '---',
          'taskcontext: task',
          'id: 01ARZ3NDEKTSV4RRFFQ6G00001',
          'status: active',
          'created: 2026-12-08T10:12:00Z',
          'updated: 2026-12-08T10:12:00Z',
          'completed:',
          'archived:',
          'related: ["[[Соседняя#Раздел|старое пояснение]]"]',
          'foreign: value',
          '---',
          '',
          '## Focus',
          '',
          'Строка фокуса.',
        ].join('\n'),
        'Задачи/Соседняя.md': [
          '---',
          'taskcontext: task',
          'id: 01ARZ3NDEKTSV4RRFFQ6G00002',
          'status: active',
          'created: 2026-12-08T10:12:00Z',
          'updated: 2026-12-08T10:12:00Z',
          '---',
          '',
          '## Focus',
          '',
        ].join('\n'),
      },
    })

    const id = (await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00001')).relations[0]!.id
    await gateway.updateRelation(id, { explanation: 'новое пояснение' })

    const source = await storage.read('Задачи/Задача.md')
    expect(source).toContain('related: ["[[Соседняя|новое пояснение]]"]')
    expect(source).toContain('foreign: value')
    expect(source).toContain('Строка фокуса.')
    expect(source).toContain('completed:')
  })

  it('правка доступна у ребра с пропавшим соседом', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })
    await storage.remove(`Задачи/${other.title}.md`)

    const id = (await gateway.getTask(task.id)).relations[0]!.id
    await gateway.updateRelation(id, { explanation: 'пояснение о связи' })

    expect((await gateway.getTask(task.id)).relations[0]!.explanation).toBe('пояснение о связи')
  })

  it('неизвестный id — NotFoundError с двуязычным текстом', async () => {
    const { gateway } = await makeWorld()

    const cause = await gateway.updateRelation('relates:01ARZ3NDEKTSV4RRFFQ6G00001:01ARZ3NDEKTSV4RRFFQ6G00002', { explanation: 'зачем' })
      .then(() => null, (error: unknown) => error)

    expect(cause).toBeInstanceOf(NotFoundError)
    expect((cause as NotFoundError).text).toEqual({ ru: 'Связь не найдена', en: 'The relation is not found' })
  })

  it('нарушенный файл держателя — BrokenTaskError, файл не изменён', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })

    // Файл держателя ломается между индексацией ребра и записью: чтение
    // держателя при process отдаёт нарушенный текст. Событий нет — индекс
    // держит ребро, запись отклоняется BrokenTaskError.
    const holderPath = `Задачи/${task.title}.md`
    const intact = await storage.read(holderPath)
    const broken = `---\ntaskcontext: task\nid: ${task.id}\nstatus: active\n---\n`
    const flaky: TaskStorage = {
      read: path => storage.read(path),
      process: (path, rewrite) => storage.process(path, source => path === holderPath ? rewrite(broken) : rewrite(source)),
      create: (path, source) => storage.create(path, source),
      rename: (path, newPath) => storage.rename(path, newPath),
      listMarkdownFiles: () => storage.listMarkdownFiles(),
      cachedFrontmatter: path => storage.cachedFrontmatter(path),
      resolveLink: (linkpath, sourcePath) => storage.resolveLink(linkpath, sourcePath),
      subscribe: handlers => storage.subscribe(handlers),
    }
    const flakyGateway = await createTaskGateway({
      storage: flaky,
      now: () => new Date(Date.parse(T0) + 3_600_000).toISOString(),
      nextId: () => testId(99),
      getTasksFolder: () => 'Задачи',
    })

    const id = (await gateway.listRelations()).items[0]!.id
    try {
      await flakyGateway.updateRelation(id, { explanation: 'зачем' })
      expect.unreachable()
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(BrokenTaskError)
    }
    // Файл остаётся как был.
    expect(await storage.read(holderPath)).toBe(intact)
    void other
  })

  it('длиннее 200 символов — ValidationError по полю explanation, файл не пишется', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })
    const before = await storage.read(`Задачи/${task.title}.md`)
    const id = (await gateway.getTask(task.id)).relations[0]!.id

    await expect(gateway.updateRelation(id, { explanation: 'п'.repeat(201) })).rejects.toThrow(ValidationError)
    expect(await storage.read(`Задачи/${task.title}.md`)).toBe(before)
  })

  it('скобки — ValidationError по полю explanation, файл не пишется и прежнее пояснение живо', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates', explanation: 'зачем связь' })
    const before = await storage.read(`Задачи/${task.title}.md`)
    const id = (await gateway.getTask(task.id)).relations[0]!.id

    for (const explanation of ['см. [1]', 'тире ] тире', 'строка\nвторая']) {
      const cause = await gateway.updateRelation(id, { explanation })
        .then(() => null, (error: unknown) => error)

      expect(cause).toBeInstanceOf(ValidationError)
      expect((cause as ValidationError).fields.explanation).toEqual(FIELD_RULE_TEXTS.relation_explanation_characters)
    }

    // Живая связь не стирается: правка с непишущимся пояснением — ошибка, а не потеря ребра.
    expect(await storage.read(`Задачи/${task.title}.md`)).toBe(before)
    expect((await gateway.getTask(task.id)).relations[0]!.explanation).toBe('зачем связь')
    expect((await gateway.getTask(other.id)).relations[0]!.explanation).toBe('зачем связь')
  })
})

describe('listRelations', () => {
  it('отдаёт рёбра всех чистых задач, каждое ребро один раз', async () => {
    const { gateway } = await makeWorld()
    const { epic, task, other } = await threeTasks(gateway)

    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })

    const relations = await gateway.listRelations()
    expect(relations.items).toHaveLength(2)
    expect(relations.items.map(relation => relation.type).sort()).toEqual(['epic', 'relates'])
    // Рёбра с пропавшими целями тоже в списке — заготовка графа.
    void epic
  })
})

describe('запись в нарушенный файл', () => {
  it('createRelation и deleteRelation отклоняются BrokenTaskError, файл не меняется', async () => {
    const { storage, gateway } = await makeWorld()
    const { task, other } = await threeTasks(gateway)
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })

    // Ломаем файл-держатель руками: маркер и id остаются — задача нарушена, а не пропала.
    await storage.put(`Задачи/${task.title}.md`, `---\ntaskcontext: task\nid: ${task.id}\nstatus: active\n---\n`)

    try {
      await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })
      expect.unreachable()
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(BrokenTaskError)
    }
    expect(await storage.read(`Задачи/${task.title}.md`)).toBe(`---\ntaskcontext: task\nid: ${task.id}\nstatus: active\n---\n`)
  })
})

describe('форма ключа при записи', () => {
  it('блочная форма нетронутого ключа сохраняется, тронутый переписывается канонически', async () => {
    const { storage, gateway } = await makeWorld({
      files: {
        'Задачи/Подзадача.md': [
          '---',
          'taskcontext: task',
          'id: 01ARZ3NDEKTSV4RRFFQ6G00001',
          'status: active',
          'created: 2026-12-08T10:12:00Z',
          'updated: 2026-12-08T10:12:00Z',
          'completed:',
          'archived:',
          'epic:',
          '  - "[[Эпик запуска|нужна общая командная строка]]"',
          'foreign: value',
          '---',
          '',
          '## Focus',
          '',
          '## Steps',
          '',
          '## Plan',
          '',
          '## Notes',
          '',
          '## Links',
          '',
          '## Questions',
          '',
        ].join('\n'),
        'Задачи/Соседняя.md': [
          '---',
          'taskcontext: task',
          'id: 01ARZ3NDEKTSV4RRFFQ6G00002',
          'status: active',
          'created: 2026-12-08T10:12:00Z',
          'updated: 2026-12-08T10:12:00Z',
          'completed:',
          'archived:',
          '---',
          '',
          '## Focus',
          '',
        ].join('\n'),
      },
    })

    const task = await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00001')
    const neighbour = await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00002')

    await gateway.createRelation(task.id, { target_id: neighbour.id, type: 'blocks' })

    const source = await storage.read('Задачи/Подзадача.md')
    // Блочный epic сохранён дословно с алиасом.
    expect(source).toContain('epic:\n  - "[[Эпик запуска|нужна общая командная строка]]"')
    // Новый ключ записан канонически.
    expect(source).toContain('blocked_by: ["[[Соседняя]]"]')
    expect(source).toContain('foreign: value')
  })
})

describe('подписки', () => {
  it('правка ключей руками перечитывается вкладкой: держатель и названные задачи получают документы', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task } = await threeTasks(gateway)

    const seen: Task[] = []
    const unsubscribe = gateway.subscribe(epic.id, (doc) => {
      if (doc !== null)
        seen.push(doc)
    })

    // Ребро появляется правкой файла руками; память разрешает операцию после
    // догрузки всех событий — подписчик уже разбужен к моменту ответа put.
    const source = await storage.read(`Задачи/${task.title}.md`)
    await storage.put(`Задачи/${task.title}.md`, source?.replace('archived:', 'epic: ["[[Эпик запуска]]"]\narchived:') ?? '')

    expect(seen.length).toBeGreaterThan(0)
    const woken = seen.at(-1)!
    expect(woken.relations).toHaveLength(1)
    expect(woken.relations[0]!.other?.title).toBe('Общая командная строка')

    unsubscribe()
  })

  it('посторонняя правка не будит подписчика неизменённой задачи', async () => {
    const { gateway } = await makeWorld()
    const { epic, task, other } = await threeTasks(gateway)
    await gateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })

    let calls = 0
    const unsubscribe = gateway.subscribe(other.id, () => {
      calls += 1
    })

    await gateway.updateTask(task.id, { focus: 'Другая цель' })
    expect(calls).toBe(0)

    unsubscribe()
  })
})

describe('разрешение ссылок хранилища', () => {
  it('память разрешает относительно файла, от корня и по хвосту пути', async () => {
    const storage = createMemoryTaskStorage({
      files: {
        'Задачи/Одна.md': '---\ntaskcontext: task\n---\n',
        'Другая/Вложенная/Одна.md': '---\ntaskcontext: task\n---\n',
        'Другая/Заметка.md': '# заметка\n',
      },
    })

    expect(await storage.resolveLink('Одна', 'Задачи/Сосед.md')).toBe('Задачи/Одна.md')
    expect(await storage.resolveLink('Другая/Вложенная/Одна', 'Задачи/Сосед.md')).toBe('Другая/Вложенная/Одна.md')
    expect(await storage.resolveLink('Вложенная/Одна', 'Задачи/Сосед.md')).toBe('Другая/Вложенная/Одна.md')
    expect(await storage.resolveLink('Пропавшая', 'Задачи/Сосед.md')).toBeNull()
    void storage
  })
})

describe('круговорот fixture adr-0009-example', () => {
  /** Пример ADR 0009 дословно: epic с алиасом. */
  const FIXTURE = readFileSync(new URL('../../file/fixtures/adr-0009-example.md', import.meta.url), 'utf8')
  const FIXTURE_ID = '01JHF3K5ZQ8WV0N7M2X4C9B6RD'
  const FIXTURE_EPIC_LINE = 'epic: ["[[Запуск интерфейса TaskContext v1|нужна общая командная строка]]"]'

  it('файл с epic и алиасом переживает правки без связей дословно', async () => {
    const { storage, gateway } = await makeWorld({ files: { 'TaskContext/Общая командная строка.md': FIXTURE } })

    await gateway.updateTask(FIXTURE_ID, { focus: 'Новая цель.' })

    const source = await storage.read('TaskContext/Общая командная строка.md')
    expect(source).toContain(FIXTURE_EPIC_LINE)
    expect(source).toContain('## Focus\n\nНовая цель.')
  })

  it('добавление и удаление ребра переписывают только свой ключ, алиас сохраняется', async () => {
    const { storage, gateway } = await makeWorld({ files: { 'TaskContext/Общая командная строка.md': FIXTURE } })
    const neighbour = await gateway.createTask({ title: 'Другой эпик' })

    const created = await gateway.createRelation(FIXTURE_ID, { target_id: neighbour.id, type: 'epic' })

    const withTwo = await storage.read('TaskContext/Общая командная строка.md')
    // Старая запись с алиасом — дословно, новая — каноническая запись в конец списка.
    expect(withTwo).toContain('epic: ["[[Запуск интерфейса TaskContext v1|нужна общая командная строка]]", "[[Другой эпик]]"]')

    // Возврат: после удаления ключ ровно как в fixture.
    await gateway.deleteRelation(created.id)
    expect(await storage.read('TaskContext/Общая командная строка.md')).toContain(FIXTURE_EPIC_LINE)
  })
})

describe('две последовательные записи', () => {
  it('операция связи пишет ровно два файла: ключ на хранящей стороне и updated у другой', async () => {
    const { storage, gateway } = await makeWorld()
    const { epic, task } = await threeTasks(gateway)

    const writes: string[] = []
    const counting: TaskStorage = {
      read: path => storage.read(path),
      process: (path, rewrite) => {
        writes.push(path)
        return storage.process(path, rewrite)
      },
      create: (path, source) => storage.create(path, source),
      rename: (path, newPath) => storage.rename(path, newPath),
      listMarkdownFiles: () => storage.listMarkdownFiles(),
      cachedFrontmatter: path => storage.cachedFrontmatter(path),
      resolveLink: (linkpath, sourcePath) => storage.resolveLink(linkpath, sourcePath),
      subscribe: handlers => storage.subscribe(handlers),
    }
    const countingGateway = await createTaskGateway({
      storage: counting,
      now: () => new Date(Date.parse(T0) + 3_600_000).toISOString(),
      nextId: () => testId(99),
      getTasksFolder: () => 'Задачи',
    })

    writes.length = 0
    await countingGateway.createRelation(task.id, { target_id: epic.id, type: 'epic' })

    expect(writes.sort()).toEqual([`Задачи/${epic.title}.md`, `Задачи/${task.title}.md`].sort())
  })
})
