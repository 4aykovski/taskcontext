import type { Task, TaskRelation } from '@/model'
import type { TaskGateway } from '@/shared/data'
import type { FakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { beforeEach, describe, expect, it } from 'bun:test'
import { ref } from 'vue'
import { T0, testId } from '@/domain/test-helpers'
import { ValidationError } from '@/model'
import { createTaskGateway } from '@/shared/data/gateway'
import { createMemoryTaskStorage } from '@/shared/data/memory-storage'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { hideToast, useToast } from '@/shared/ui/toast'
import { setToastClock } from '@/shared/ui/toast/use-toast'
import { neighborAfterRemoval } from './neighbor'
import { createRelationRemoval } from './relation-delete'
import { createRelationForm, relationErrorText, relationRequestBody } from './relation-form'

const OTHER = '01ARZ3NDEKTSV4RRFFQ6G00002'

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

/** Документ задачи из шлюза — для форм, которым нужен свежий документ. */
async function taskOf(gateway: TaskGateway, title: string): Promise<Task> {
  return gateway.getTask((await gateway.createTask({ title })).id)
}

let clock: FakeTimerClock

beforeEach(() => {
  hideToast()
  clock = fakeTimerClock()
  setToastClock(clock)
})

describe('relationRequestBody — заявка из состояния формы', () => {
  it('собирает тело заявки: цель, тип и признак источника', () => {
    const form = relationRequestBody({
      targetId: ref(OTHER),
      type: ref('blocks'),
      currentIsSource: ref(true),
    })

    expect(form).toEqual({ target_id: OTHER, type: 'blocks', current_is_source: true })
  })
})

describe('createRelationForm — отправка', () => {
  it('создаёт связь и сбрасывает выбор цели', async () => {
    const gateway = await makeGateway()
    const task = ref(await taskOf(gateway, 'Задача'))
    const other = await taskOf(gateway, 'Соседняя задача')
    const form = createRelationForm({ task, gateway })

    form.targetId.value = other.id
    form.type.value = 'relates'

    expect(form.canAdd.value).toBe(true)
    expect(await form.submit()).toBe(true)

    expect(form.targetId.value).toBe('')
    expect(form.error.value).toBeNull()
    expect(form.pending.value).toBe(false)

    // Документ приходит подпиской — форма читает связи из задачи.
    expect(task.value.relations).toHaveLength(0)
    const fresh = await gateway.getTask(task.value.id)
    expect(fresh.relations).toHaveLength(1)
  })

  it('ошибка правила — текст под формой по полю', async () => {
    const gateway = await makeGateway()
    const task = ref(await taskOf(gateway, 'Задача'))
    const form = createRelationForm({ task, gateway })

    form.targetId.value = task.value.id
    expect(await form.submit()).toBe(false)
    expect(form.error.value).toBe('Задача не может быть связана сама с собой')
    expect(form.pending.value).toBe(false)
  })

  it('конфликт дубля — текст кода', async () => {
    const gateway = await makeGateway()
    const task = ref(await taskOf(gateway, 'Задача'))
    const other = await taskOf(gateway, 'Соседняя задача')
    await gateway.createRelation(task.value.id, { target_id: other.id, type: 'relates' })
    const form = createRelationForm({ task, gateway })

    form.targetId.value = other.id
    form.type.value = 'relates'
    expect(await form.submit()).toBe(false)
    expect(form.error.value).toBe('Такая связь между этими задачами уже есть')
  })

  it('пустая цель не отправляется', async () => {
    const gateway = await makeGateway()
    const task = ref(await taskOf(gateway, 'Задача'))
    const form = createRelationForm({ task, gateway })

    expect(form.canAdd.value).toBe(false)
    expect(await form.submit()).toBe(false)
  })

  it('сброс возвращает тип и роль к исходным', async () => {
    const gateway = await makeGateway()
    const task = ref(await taskOf(gateway, 'Задача'))
    const form = createRelationForm({ task, gateway })

    form.type.value = 'blocks'
    form.currentIsSource.value = true
    form.error.value = 'ошибка'
    form.reset()

    // String(): присваивание выше сузило тип поля литералом 'blocks'.
    expect(String(form.type.value)).toBe('epic')
    expect(form.currentIsSource.value).toBe(false)
    expect(form.error.value).toBeNull()
  })
})

describe('relationErrorText — тексты ошибок', () => {
  it('ValidationError: текст нарушенного поля на выбранном языке', () => {
    const error = new ValidationError({ target_id: { ru: 'Задача не может быть связана сама с собой', en: 'A task cannot be related to itself' } })

    expect(relationErrorText(error, 'ru')).toBe('Задача не может быть связана сама с собой')
    expect(relationErrorText(error, 'en')).toBe('A task cannot be related to itself')
  })

  it('прочее — запасной текст', () => {
    expect(relationErrorText(new Error('boom'))).toBe('Не удалось выполнить операцию')
  })
})

describe('createRelationRemoval — удаление с отменой', () => {
  it('успех: тост с «Отменить», отмена пересоздаёт связь прежними параметрами', async () => {
    const gateway = await makeGateway()
    const task = await taskOf(gateway, 'Задача')
    const other = await taskOf(gateway, 'Соседняя задача')
    // other — эпик задачи: ребро from=other, to=task; роль «подзадача».
    await gateway.createRelation(task.id, { target_id: other.id, type: 'epic' })
    const relation = (await gateway.getTask(task.id)).relations[0]!

    const removal = createRelationRemoval({ gateway })
    expect(await removal.remove(task, relation)).toBe(true)

    const { toast, runAction } = useToast()
    expect(toast.value?.message).toBe('Связь удалена')
    expect(toast.value?.actionLabel).toBe('Отменить')
    expect((await gateway.getTask(task.id)).relations).toHaveLength(0)

    runAction()
    await removal.undo.value
    const restored = (await gateway.getTask(task.id)).relations[0]
    expect(restored?.other?.id).toBe(other.id)
    expect(restored?.type).toBe('epic')
  })

  it('связь с пропавшим соседом удаляется без отмены — пересоздавать нечего', async () => {
    const gateway = await makeGateway()
    const task = await taskOf(gateway, 'Задача')
    const other = await taskOf(gateway, 'Соседняя задача')
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })
    const missing: TaskRelation = { ...(await gateway.getTask(task.id)).relations[0]!, other: null }

    const removal = createRelationRemoval({ gateway })
    expect(await removal.remove(task, missing)).toBe(true)

    const { toast } = useToast()
    expect(toast.value?.message).toBe('Связь удалена')
    expect(toast.value?.actionLabel).toBeNull()
  })

  it('отказ: тост с текстом ошибки, связь остаётся', async () => {
    const gateway = await makeGateway()
    const task = await taskOf(gateway, 'Задача')
    const other = await taskOf(gateway, 'Соседняя задача')
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })
    const relation = (await gateway.getTask(task.id)).relations[0]!

    const removal = createRelationRemoval({ gateway: {
      createRelation: gateway.createRelation,
      deleteRelation: async () => {
        throw new ValidationError({ target_id: { ru: 'нельзя', en: 'no' } })
      },
    } })
    expect(await removal.remove(task, relation)).toBe(false)

    const { toast } = useToast()
    expect(toast.value?.message).toBe('нельзя')
    expect((await gateway.getTask(task.id)).relations).toHaveLength(1)
  })

  it('повторный запуск во время операции игнорируется', async () => {
    const gateway = await makeGateway()
    const task = await taskOf(gateway, 'Задача')
    const other = await taskOf(gateway, 'Соседняя задача')
    await gateway.createRelation(task.id, { target_id: other.id, type: 'relates' })
    const relation = (await gateway.getTask(task.id)).relations[0]!

    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const removal = createRelationRemoval({ gateway: {
      createRelation: gateway.createRelation,
      deleteRelation: async () => {
        await gate
      },
    } })

    const first = removal.remove(task, relation)
    expect(await removal.remove(task, relation)).toBe(false)
    release()
    expect(await first).toBe(true)
  })
})

describe('neighborAfterRemoval — возврат фокуса', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

  it('следующая запись, иначе предыдущая', () => {
    expect(neighborAfterRemoval(items, 'b')?.id).toBe('c')
    expect(neighborAfterRemoval(items, 'c')?.id).toBe('b')
    expect(neighborAfterRemoval(items, 'a')?.id).toBe('b')
    expect(neighborAfterRemoval(items, 'x')).toBeUndefined()
  })
})
