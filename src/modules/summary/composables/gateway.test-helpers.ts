import type { TaskGateway } from '@/shared/data'
import { T0, testId } from '@/domain/test-helpers'
import { createMemoryTaskStorage, createTaskGateway } from '@/shared/data'

/**
 * Стенды сводки поверх хранилища в памяти: тот же канонический файл, что в
 * тестах шлюза (`gateway.test.ts`), и обёртка `makeGateway` с двигаемой
 * стрелкой часов — спискам нужны различные `updated_at` и дедлайны.
 */

/** Файл задачи: минимальный канонический документ по ADR 0009. */
export function taskFile(overrides: {
  id?: string
  title?: string
  status?: string
  category?: string
  tags?: string
  deadline?: string
  created?: string
  updated?: string
  focus?: string
  body?: string
}): string {
  const o = {
    id: '01ARZ3NDEKTSV4RRFFQ6G00001',
    title: 'Задача',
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
    '---',
    '',
    '## Focus',
    '',
    o.focus,
    '',
    o.body,
  ].filter(line => line !== '').join('\n')}\n`
}

/** Обёртка шлюза над хранилищем в памяти: часы идут на час за задачу. */
export async function makeSummaryGateway(options: { files?: Record<string, string> } = {}) {
  const storage = createMemoryTaskStorage({ files: options.files })
  let tick = 0

  const gateway: TaskGateway = await createTaskGateway({
    storage,
    now: () => new Date(Date.parse(T0) + tick * 3_600_000).toISOString(),
    nextId: () => {
      tick += 1
      return testId(tick + 2)
    },
    getTasksFolder: () => 'Задачи',
  })

  return { storage, gateway }
}
