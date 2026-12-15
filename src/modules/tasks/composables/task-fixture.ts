import type { Relation, Step, Task } from '@/model'

/**
 * Фикстуры тестов модуля задач: минимальные документ и шаг с той же формой
 * полей, что у шлюза (ADR 0014). Значения фиксированные — тесты не зависят
 * ни от часов, ни от генератора id.
 */

/** Дата по умолчанию для фикстур: тесты не зависят от текущего дня. */
const FIXTURE_TIME = '2026-12-06T10:00:00Z'

/** Минимальный документ задачи для тестов: все поля присутствуют всегда. */
export function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: '01J2C3D4E5F6G7H8J9K0M1N2P3',
    title: 'Собрать стенд',
    focus: 'Стенд поднимается одной командой',
    category: 'Инфра',
    tags: ['стенд'],
    deadline: '2026-12-31',
    status: 'active',
    created_at: FIXTURE_TIME,
    updated_at: FIXTURE_TIME,
    completed_at: null,
    archived_at: null,
    current_step: null,
    steps_done: 0,
    open_questions: 0,
    steps: [],
    plan: [],
    notes: [],
    links: [],
    questions: [],
    relations: [],
    ...overrides,
  }
}

/** Открытый шаг цепочки задачи-минимум для тестов. */
export function stepFixture(overrides: Partial<Step> = {}): Step {
  return {
    id: '01J2C3D4E5F6G7H8J9K0M1N2P4',
    task_id: '01J2C3D4E5F6G7H8J9K0M1N2P3',
    title: 'Прочитать письмо',
    description: '',
    done: false,
    started_at: FIXTURE_TIME,
    completed_at: null,
    ...overrides,
  }
}

/** Связь для тестов: направление и тип — как в документе шлюза. */
export function relationFixture(
  id: string,
  from: string,
  to: string,
  type: Relation['type'] = 'relates',
  createdAt = FIXTURE_TIME,
): Relation {
  return { id, from_id: from, to_id: to, type, explanation: null, created_at: createdAt }
}
