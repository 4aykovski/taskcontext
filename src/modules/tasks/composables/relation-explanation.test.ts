import type { Locale, Task, TaskRelation } from '@/model'
import type { TaskGateway } from '@/shared/data'
import type { FakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { beforeEach, describe, expect, it } from 'bun:test'
import { ref } from 'vue'
import { T0, testId } from '@/domain/test-helpers'
import { FIELD_RULE_TEXTS, NOT_FOUND_TEXTS, NotFoundError, ValidationError } from '@/model'
import { createTaskGateway } from '@/shared/data/gateway'
import { createMemoryTaskStorage } from '@/shared/data/memory-storage'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { hideToast, useToast } from '@/shared/ui/toast'
import { setToastClock } from '@/shared/ui/toast/use-toast'
import { createRelationExplanation } from './relation-explanation'

/** Шлюз над памятью: настоящие правила связи и записи файлов. */
async function makeGateway(): Promise<TaskGateway> {
  const storage = createMemoryTaskStorage()
  let tick = 0
  return createTaskGateway({
    storage,
    now: () => new Date(Date.parse(T0) + (tick += 1) * 3_600_000).toISOString(),
    nextId: () => testId(tick + 10),
    getTasksFolder: () => 'Задачи',
  })
}

/** Связанная пара задач: связь создаёт первая. */
async function relatedPair(gateway: TaskGateway, explanation?: string): Promise<{ task: Task, relation: TaskRelation, otherId: string }> {
  const task = await gateway.createTask({ title: 'Задача' })
  const other = await gateway.createTask({ title: 'Соседняя задача' })
  await gateway.createRelation(task.id, { target_id: other.id, type: 'relates', explanation })
  const doc = await gateway.getTask(task.id)
  return { task: doc, relation: doc.relations[0]!, otherId: other.id }
}

let clock: FakeTimerClock

beforeEach(() => {
  hideToast()
  clock = fakeTimerClock()
  setToastClock(clock)
})

describe('createRelationExplanation — правка на месте', () => {
  it('сохранение (Enter и уход из поля — один commit): запрос с обрезанным значением, правка закрыта', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway)
    const taskRef = ref(task)
    const editor = createRelationExplanation({ task: taskRef, gateway, locale: 'ru' })

    editor.start(relation)
    expect(editor.editingId.value).toBe(relation.id)
    // Прежний текст в поле: у связи без пояснения он пустой.
    expect(editor.draft.value).toBe('')

    // Enter и уход из поля ведут один и тот же commit.
    editor.draft.value = '  зачем связь  '
    expect(await editor.commit()).toBe(true)
    expect(editor.editingId.value).toBeNull()
    expect(editor.error.value).toBeNull()

    const saved = await gateway.getTask(task.id)
    expect(saved.relations[0]!.explanation).toBe('зачем связь')
  })

  it('открытие подставляет прежнее пояснение', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway, 'прежнее')
    const editor = createRelationExplanation({ task: ref(task), gateway, locale: 'ru' })

    editor.start(relation)
    expect(editor.draft.value).toBe('прежнее')
  })

  it('Esc отменяет правку без запроса', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway, 'прежнее')
    const editor = createRelationExplanation({ task: ref(task), gateway, locale: 'ru' })

    editor.start(relation)
    editor.draft.value = 'другое'
    editor.cancel()

    expect(editor.editingId.value).toBeNull()
    expect((await gateway.getTask(task.id)).relations[0]!.explanation).toBe('прежнее')
  })

  it('неизменившееся закрывается молча, без запроса', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway, 'прежнее')
    let calls = 0
    const editor = createRelationExplanation({
      task: ref(task),
      locale: 'ru',
      gateway: {
        updateRelation: async () => {
          calls += 1
        },
      },
    })

    editor.start(relation)
    editor.draft.value = 'прежнее'
    expect(await editor.commit()).toBe(true)
    expect(calls).toBe(0)
    expect(editor.editingId.value).toBeNull()

    // Без пояснения пустое поле — тоже неизменившееся.
    const bare = (await gateway.getTask(task.id)).relations[0]!
    const without = createRelationExplanation({
      task: ref(task),
      locale: 'ru',
      gateway: {
        updateRelation: async () => {
          calls += 1
        },
      },
    })
    without.start(bare)
    expect(await without.commit()).toBe(true)
    expect(calls).toBe(0)
  })

  it('стёртое до пустого сохраняется: алиас уходит, связь на месте', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway, 'прежнее')
    const editor = createRelationExplanation({ task: ref(task), gateway, locale: 'ru' })

    editor.start(relation)
    editor.draft.value = ''
    expect(await editor.commit()).toBe(true)

    const saved = await gateway.getTask(task.id)
    expect(saved.relations).toHaveLength(1)
    expect(saved.relations[0]!.explanation).toBeNull()
    expect(saved.relations[0]!.other?.id).toBe(relation.other!.id)
  })

  it('повторный commit во время запроса заблокирован', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway)
    const { promise: gate, resolve: release } = Promise.withResolvers<void>()
    let calls = 0
    const editor = createRelationExplanation({
      task: ref(task),
      locale: 'ru',
      gateway: {
        updateRelation: async () => {
          calls += 1
          await gate
        },
      },
    })

    editor.start(relation)
    editor.draft.value = 'зачем'
    const first = editor.commit()
    expect(editor.pending.value).toBe(true)
    expect(await editor.commit()).toBe(false)
    release()
    expect(await first).toBe(true)
    expect(calls).toBe(1)
    expect(editor.pending.value).toBe(false)
  })

  it('ошибка длины оставляет поле открытым с текстом под ним, введённый текст на месте', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway)
    const editor = createRelationExplanation({
      task: ref(task),
      locale: 'ru',
      gateway: {
        updateRelation: async () => {
          throw new ValidationError({ explanation: FIELD_RULE_TEXTS.relation_explanation_max })
        },
      },
    })

    editor.start(relation)
    editor.draft.value = 'п'.repeat(201)
    expect(await editor.commit()).toBe(false)

    expect(editor.editingId.value).toBe(relation.id)
    expect(editor.draft.value).toBe('п'.repeat(201))
    expect(editor.error.value).toBe('Пояснение не может быть длиннее 200 символов')
    expect(editor.error.value).toBe(FIELD_RULE_TEXTS.relation_explanation_max.ru)
  })

  it('ошибка длины показывается и на английском', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway)
    const editor = createRelationExplanation({
      task: ref(task),
      gateway: {
        updateRelation: async () => {
          throw new ValidationError({ explanation: FIELD_RULE_TEXTS.relation_explanation_max })
        },
      },
      locale: 'en' as Locale,
    })

    editor.start(relation)
    editor.draft.value = 'п'.repeat(201)
    await editor.commit()
    expect(editor.error.value).toBe(FIELD_RULE_TEXTS.relation_explanation_max.en)
  })

  it('прочая ошибка — тост, поле остаётся открытым с введённым текстом', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway)
    const editor = createRelationExplanation({
      task: ref(task),
      locale: 'ru',
      gateway: {
        updateRelation: async () => {
          throw new NotFoundError(NOT_FOUND_TEXTS.relation_not_found.ru, NOT_FOUND_TEXTS.relation_not_found)
        },
      },
    })

    editor.start(relation)
    editor.draft.value = 'зачем'
    expect(await editor.commit()).toBe(false)

    const { toast } = useToast()
    expect(toast.value?.message).toBe('Связь не найдена')
    expect(editor.editingId.value).toBe(relation.id)
    expect(editor.draft.value).toBe('зачем')
    expect(editor.error.value).toBeNull()
  })

  it('пропавшая связь закрывает правку молча', async () => {
    const gateway = await makeGateway()
    const { task, relation } = await relatedPair(gateway)
    let calls = 0
    const taskRef = ref<Task>(task)
    const editor = createRelationExplanation({
      task: taskRef,
      gateway: {
        updateRelation: async () => {
          calls += 1
        },
      },
      locale: 'ru',
    })

    editor.start(relation)
    expect(editor.editingId.value).toBe(relation.id)

    // Связь ушла из документа — подписка шлюза принесла документ без неё.
    taskRef.value = { ...task, relations: [] }

    expect(editor.editingId.value).toBeNull()
    expect(calls).toBe(0)
    expect(editor.error.value).toBeNull()
  })

  it('пока запрос идёт, открыть другую правку нельзя', async () => {
    const gateway = await makeGateway()
    const { task, relation, otherId } = await relatedPair(gateway)
    await gateway.createRelation(task.id, { target_id: otherId, type: 'blocks' })
    const second = (await gateway.getTask(task.id)).relations[1]!
    const { promise: gate, resolve: release } = Promise.withResolvers<void>()
    const editor = createRelationExplanation({
      task: ref(task),
      locale: 'ru',
      gateway: {
        updateRelation: async () => {
          await gate
        },
      },
    })

    editor.start(relation)
    editor.draft.value = 'зачем'
    const first = editor.commit()

    editor.start(second)
    expect(editor.editingId.value).toBe(relation.id)

    release()
    await first
  })
})
