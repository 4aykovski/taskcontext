import type { TaskGateway } from './gateway'
import { describe, expect, it } from 'bun:test'
import { T0, testId } from '@/domain/test-helpers'
import { createTaskGateway } from './gateway'
import { createMemoryTaskStorage } from './memory-storage'

/** Обёртка шлюза над хранилищем в памяти — как в gateway.test.ts. */
async function makeGateway(options: { files?: Record<string, string> } = {}) {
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

  return { gateway }
}

/** Файл задачи с неверным статусом: маркер и id читаются, структура нарушена. */
const brokenFile = [
  '---',
  'taskcontext: task',
  'id: 01ARZ3NDEKTSV4RRFFQ6G00002',
  'status: wrong',
  `created: ${T0}`,
  `updated: ${T0}`,
  '---',
  '',
  '## Focus',
  '',
].join('\n')

describe('Поиски шлюза по id и пути — виды получают пути только от шлюза', () => {
  it('taskPath чистой задачи — путь её файла', async () => {
    const { gateway } = await makeGateway()
    const task = await gateway.createTask({ title: 'Дизайн сводки' })

    expect(gateway.taskPath(task.id)).toBe('Задачи/Дизайн сводки.md')
  })

  it('taskPath нарушенной задачи — путь из нарушенной записи', async () => {
    const { gateway } = await makeGateway({ files: { 'Задачи/Сломана.md': brokenFile } })

    expect(gateway.taskPath('01ARZ3NDEKTSV4RRFFQ6G00002')).toBe('Задачи/Сломана.md')
  })

  it('taskPath неизвестного id — null', async () => {
    const { gateway } = await makeGateway()

    expect(gateway.taskPath('01ARZ3NDEKTSV4RRFFQ6G00009')).toBeNull()
  })

  it('taskIdForPath чистого файла — id из документа', async () => {
    const { gateway } = await makeGateway()
    const task = await gateway.createTask({ title: 'Цепочка шагов' })

    expect(gateway.taskIdForPath('Задачи/Цепочка шагов.md')).toBe(task.id)
  })

  it('taskIdForPath нарушенного файла — id из свойств', async () => {
    const { gateway } = await makeGateway({ files: { 'Задачи/Сломана.md': brokenFile } })

    expect(gateway.taskIdForPath('Задачи/Сломана.md')).toBe('01ARZ3NDEKTSV4RRFFQ6G00002')
  })

  it('taskIdForPath пути без маркера и неизвестного пути — null', async () => {
    const { gateway } = await makeGateway({ files: { 'Заметки/Обычная.md': '# Заметка\n' } })

    expect(gateway.taskIdForPath('Заметки/Обычная.md')).toBeNull()
    expect(gateway.taskIdForPath('Заметки/Нет такой.md')).toBeNull()
  })

  it('обе функции на интерфейсе шлюза — по синхронной подписи', async () => {
    const gateway: TaskGateway = await makeGateway().then(result => result.gateway)

    expect(typeof gateway.taskPath).toBe('function')
    expect(typeof gateway.taskIdForPath).toBe('function')
  })
})
