import type { TaskCard } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { describe, expect, it } from 'bun:test'
import { T0, testId } from '@/domain/test-helpers'
import { createTaskGateway } from '@/shared/data'
import { createMemoryTaskStorage } from '@/shared/data/memory-storage'
import { flushMicrotasks } from '@/shared/lib/microtasks.test-helpers'
import { loadRelationTargets, useRelationTargets } from './use-relation-targets'

/** Стенд: шлюз над памятью и задачи всех статусов. */
async function makeGateway() {
  const storage = createMemoryTaskStorage()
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

  const active = await gateway.createTask({ title: 'Активная' })
  const completed = await gateway.createTask({ title: 'Завершённая' })
  await gateway.completeTask(completed.id)
  const archived = await gateway.createTask({ title: 'В архиве' })
  await gateway.archiveTask(archived.id)

  return { gateway, storage, active, completed, archived }
}

const titles = (cards: TaskCard[]) => cards.map(card => card.title).sort()

describe('цели формы связей', () => {
  it('карточки всех статусов одним списком', async () => {
    const { gateway, active } = await makeGateway()

    const targets = await loadRelationTargets(gateway)

    expect(targets).toHaveLength(3)
    expect(titles(targets)).toEqual(['Активная', 'В архиве', 'Завершённая'])
    // Карточка — то, что показывает форма: статус группы и название.
    expect(targets.filter(card => card.status === 'active').map(card => card.id)).toEqual([active.id])
    expect(targets.every(card => ['active', 'completed', 'archived'].includes(card.status))).toBe(true)
  })

  it('состояние перечитывается на открытие вкладки: свежие статусы соседей', async () => {
    const { gateway, active, completed } = await makeGateway()

    const { targets, reload } = useRelationTargets(gateway)
    await flushMicrotasks()
    expect(targets.value.find(card => card.id === completed.id)?.status).toBe('completed')

    // Сосед вернулся в работу, страница задачи не менялась — открытие вкладки перечитывает.
    await gateway.reopenTask(completed.id)
    await reload()
    await flushMicrotasks()

    expect(targets.value.find(card => card.id === completed.id)?.status).toBe('active')
    expect(targets.value.find(card => card.id === active.id)?.status).toBe('active')
  })

  it('неудача перечитывания — пустой список, форма остаётся рабочей', async () => {
    const { gateway, completed } = await makeGateway()

    // Списки падают (сеть недоступна): цели пустые, ошибки наружу не идут.
    const failing = {
      ...gateway,
      listTasks: () => Promise.reject(new Error('сеть недоступна')),
    } as unknown as TaskGateway

    const { targets, reload } = useRelationTargets(failing)
    await flushMicrotasks()
    await reload()
    await flushMicrotasks()

    expect(targets.value).toEqual([])
    // Сосед не потерялся: шлюз как был.
    expect((await gateway.getTask(completed.id)).title).toBe('Завершённая')
  })
})
