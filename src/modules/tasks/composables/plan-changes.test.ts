import type { PlanItem } from '@/model'
import { describe, expect, it } from 'bun:test'
import { withCreatedPlanItem, withoutPlanItem, withUpdatedPlanItem } from './plan-changes'
import { taskFixture } from './task-fixture'

function itemFixture(overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    id: '01J2C3D4E5F6G7H8J9K0M1N2P4',
    text: 'Прототип на CommandDialog',
    position: 1,
    ...overrides,
  }
}

describe('withCreatedPlanItem', () => {
  it('дописывает пункт в конец и ставит позицию по порядку', () => {
    const task = taskFixture({ plan: [itemFixture()] })
    const item = itemFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', text: 'Второй', position: 2 })

    const next = withCreatedPlanItem(task, item)

    expect(next.plan).toEqual([itemFixture(), { ...item, position: 2 }])
    expect(task.plan).toHaveLength(1)
    expect(next).not.toBe(task)
  })

  it('держит порядок массива: новые снизу', () => {
    const first = itemFixture()
    const second = itemFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', text: 'Второй', position: 2 })

    const next = withCreatedPlanItem(withCreatedPlanItem(taskFixture(), first), second)

    expect(next.plan.map(item => item.text)).toEqual(['Прототип на CommandDialog', 'Второй'])
    expect(next.plan.map(item => item.position)).toEqual([1, 2])
  })
})

describe('withUpdatedPlanItem', () => {
  it('заменяет текст, сохраняя позицию и остальные пункты', () => {
    const first = itemFixture()
    const second = itemFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', text: 'Второй', position: 2 })
    const task = taskFixture({ plan: [first, second] })
    const edited = itemFixture({ text: 'Готовый текст', position: 1 })

    const next = withUpdatedPlanItem(task, edited)

    expect(next.plan[0]).toEqual({ id: first.id, text: 'Готовый текст', position: 1 })
    expect(next.plan[1]).toEqual(second)
    expect(task.plan[0]?.text).toBe('Прототип на CommandDialog')
  })

  it('оставляет документ как есть, если пункта с таким id нет', () => {
    const task = taskFixture({ plan: [itemFixture()] })

    expect(withUpdatedPlanItem(task, itemFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P9' }))).toBe(task)
  })
})

describe('withoutPlanItem', () => {
  it('убирает пункт по id и перенумеровывает оставшиеся без пропусков', () => {
    const first = itemFixture()
    const second = itemFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', text: 'Второй', position: 2 })
    const third = itemFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', text: 'Третий', position: 3 })
    const task = taskFixture({ plan: [first, second, third] })

    const next = withoutPlanItem(task, second.id)

    expect(next.plan.map(item => item.text)).toEqual(['Прототип на CommandDialog', 'Третий'])
    expect(next.plan.map(item => item.position)).toEqual([1, 2])
    expect(task.plan).toHaveLength(3)
  })

  it('отсутствующий пункт оставляет список прежним', () => {
    const task = taskFixture({ plan: [itemFixture()] })

    expect(withoutPlanItem(task, '01J2C3D4E5F6G7H8J9K0M1N2P9').plan).toEqual(task.plan)
  })
})
