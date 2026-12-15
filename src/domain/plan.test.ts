import type { Fixture } from './test-helpers'
import type { NotFoundError, Task, ValidationError } from '@/model'
import { describe, expect, it } from 'bun:test'
import { FIELD_RULE_TEXTS } from '@/model'
import { createPlanItem, deletePlanItem, updatePlanItem } from './plan'
import { createTask } from './task'
import { fixture, T0, T1, T2, T3 } from './test-helpers'

/** Кириллическая строка заданной длины в символах. */
const ru = (n: number): string => 'я'.repeat(n)

/** Задача с пунктами плана «Первый» и «Второй». */
function taskWithPlan(): { task: Task, firstId: string, secondId: string, fx: Fixture } {
  const fx = fixture()
  const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
  const first = createPlanItem(task, { text: 'Первый' }, fx.deps)
  const second = createPlanItem(first.task, { text: 'Второй' }, fx.deps)
  return { task: second.task, firstId: first.item.id, secondId: second.item.id, fx }
}

describe('createPlanItem — создание пункта', () => {
  it('чеканит пункт в конец плана: позиция — по порядку списка, updated_at двигается', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const moved = createPlanItem(task, { text: 'Прототип на CommandDialog' }, fx.deps)

    expect(moved.item.id).toBe(fx.ids()[1])
    expect(moved.item.text).toBe('Прототип на CommandDialog')
    expect(moved.item.position).toBe(1)
    expect(moved.position).toBe(1)
    expect(moved.task.updated_at).toBe(T0)
    expect(moved.task.plan).toHaveLength(1)
  })

  it('позиции считаются с единицы без пропусков: второй пункт — позиция 2', () => {
    const { task, firstId, secondId } = taskWithPlan()

    expect(task.plan[0].id).toBe(firstId)
    expect(task.plan[0].position).toBe(1)
    expect(task.plan[1].id).toBe(secondId)
    expect(task.plan[1].position).toBe(2)
  })

  it('текст хранится обрезанным; пустой — plan_item_text_required, длиннее 500 — plan_item_text_max', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const moved = createPlanItem(task, { text: '  Третий  ' }, fx.deps)
    expect(moved.item.text).toBe('Третий')

    try {
      createPlanItem(task, { text: '   ' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.text).toEqual(FIELD_RULE_TEXTS.plan_item_text_required)
    }

    try {
      createPlanItem(task, { text: ru(501) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.text).toEqual(FIELD_RULE_TEXTS.plan_item_text_max)
    }
    expect(task.plan).toHaveLength(0)
  })
})

describe('updatePlanItem — правка пункта', () => {
  it('меняет текст: позиция не трогается, updated_at двигается', () => {
    const { task, firstId, secondId, fx } = taskWithPlan()
    fx.clock.set(T2)

    const moved = updatePlanItem(task, firstId, { text: 'Готовый текст' }, fx.deps)

    const item = moved.task.plan.find(candidate => candidate.id === firstId)!
    expect(item.text).toBe('Готовый текст')
    expect(item.position).toBe(1)
    expect(moved.position).toBe(1)
    expect(moved.task.plan.find(candidate => candidate.id === secondId)?.position).toBe(2)
    expect(moved.task.updated_at).toBe(T2)
  })

  it('тот же текст — no-op: updated_at на месте', () => {
    const { task, firstId, fx } = taskWithPlan()
    fx.clock.set(T1)

    const moved = updatePlanItem(task, firstId, { text: 'Первый' }, fx.deps)

    expect(moved.task.updated_at).toBe(T0)
  })

  it('неизвестный пункт — NotFoundError «Пункт плана не найден», документ не тронут', () => {
    const { task, fx } = taskWithPlan()

    try {
      updatePlanItem(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', { text: 'Текст' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Пункт плана не найден')
    }
    expect(task.updated_at).toBe(T0)
  })
})

describe('deletePlanItem — удаление пункта', () => {
  it('вырезает пункт: позиции остальных остаются сплошными, updated_at двигается', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = createPlanItem(task, { text: 'Первый' }, fx.deps)
    const second = createPlanItem(first.task, { text: 'Второй' }, fx.deps)
    const third = createPlanItem(second.task, { text: 'Третий' }, fx.deps)
    fx.clock.set(T1)

    const moved = deletePlanItem(third.task, second.item.id, fx.deps)

    expect(moved.plan).toHaveLength(2)
    expect(moved.plan[0].id).toBe(first.item.id)
    expect(moved.plan[0].position).toBe(1)
    expect(moved.plan[1].id).toBe(third.item.id)
    expect(moved.plan[1].position).toBe(2)
    expect(moved.updated_at).toBe(T1)
  })

  it('неизвестный пункт — NotFoundError, updated_at на месте', () => {
    const { task, fx } = taskWithPlan()
    fx.clock.set(T3)

    try {
      deletePlanItem(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Пункт плана не найден')
    }
    expect(task.plan).toHaveLength(2)
    expect(task.updated_at).toBe(T0)
  })

  it('входной документ не мутируется', () => {
    const { task, secondId, fx } = taskWithPlan()
    const before = structuredClone(task)
    fx.clock.set(T1)

    const moved = deletePlanItem(task, secondId, fx.deps)

    expect(task).toEqual(before)
    expect(moved.plan).toHaveLength(1)
  })
})
