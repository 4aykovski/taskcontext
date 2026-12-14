import { describe, expect, it } from 'bun:test'
import { withAdvancedSteps, withCreatedStep, withUndoAdvance, withUpdatedStep } from './step-changes'
import { stepFixture, taskFixture } from './task-fixture'

describe('withCreatedStep', () => {
  it('дописывает шаг в конец цепочки и делает его текущим', () => {
    const task = taskFixture()
    const step = stepFixture()

    const updated = withCreatedStep(task, step)

    expect(updated.steps).toEqual([step])
    expect(updated.steps.at(-1)?.id).toBe(step.id)
    expect(updated.current_step).toEqual({ id: step.id, title: step.title })
  })

  it('пересчитывает steps_done и оставляет выполненные впереди открытыми', () => {
    const doneStep = stepFixture({
      id: '01J2C3D4E5F6G7H8J9K0M1N2P5',
      title: 'Готовый шаг',
      done: true,
      completed_at: '2026-12-06T12:00:00Z',
    })
    const task = taskFixture({ steps: [doneStep], steps_done: 1, current_step: null })
    const step = stepFixture({ title: 'Новый текущий' })

    const updated = withCreatedStep(task, step)

    expect(updated.steps).toEqual([doneStep, step])
    expect(updated.steps_done).toBe(1)
    expect(updated.current_step).toEqual({ id: step.id, title: step.title })
  })

  it('не меняет исходный документ и не двигает updated_at', () => {
    const task = taskFixture()
    const step = stepFixture()

    const updated = withCreatedStep(task, step)

    expect(task.steps).toEqual([])
    expect(task.current_step).toBeNull()
    expect(updated.updated_at).toBe(task.updated_at)
    expect(updated).not.toBe(task)
  })
})

describe('withAdvancedSteps', () => {
  it('завершает шаг и дописывает следующий в конец цепочки', () => {
    const step = stepFixture()
    const task = taskFixture({ steps: [step], current_step: { id: step.id, title: step.title } })

    const done = stepFixture({ done: true, completed_at: '2026-12-06T12:00:00Z' })
    const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', title: 'Ответить на письмо' })

    const updated = withAdvancedSteps(task, done, next)

    expect(updated.steps).toEqual([done, next])
    expect(updated.steps[0].done).toBe(true)
    expect(updated.steps[1].done).toBe(false)
    expect(updated.current_step).toEqual({ id: next.id, title: next.title })
    expect(updated.steps_done).toBe(1)
  })

  it('пересчитывает steps_done на цепочке из нескольких ходов', () => {
    const first = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', done: true, completed_at: '2026-12-06T11:00:00Z' })
    const second = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', title: 'Второй шаг' })
    const task = taskFixture({
      steps: [first, second],
      steps_done: 1,
      current_step: { id: second.id, title: second.title },
    })

    const done = stepFixture({ id: second.id, done: true, completed_at: '2026-12-06T12:00:00Z' })
    const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P7', title: 'Третий шаг' })

    const updated = withAdvancedSteps(task, done, next)

    expect(updated.steps).toEqual([first, done, next])
    expect(updated.steps_done).toBe(2)
    expect(updated.current_step).toEqual({ id: next.id, title: next.title })
  })

  it('не меняет исходный документ и не двигает updated_at', () => {
    const step = stepFixture()
    const task = taskFixture({ steps: [step], current_step: { id: step.id, title: step.title } })

    const done = stepFixture({ done: true, completed_at: '2026-12-06T12:00:00Z' })
    const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', title: 'Ответить на письмо' })

    const updated = withAdvancedSteps(task, done, next)

    expect(task.steps).toEqual([step])
    expect(task.steps_done).toBe(0)
    expect(updated.updated_at).toBe(task.updated_at)
    expect(updated).not.toBe(task)
  })

  it('не применяет ответ о шаге, которого нет в локальной цепочке', () => {
    const step = stepFixture()
    const task = taskFixture({ steps: [step], current_step: { id: step.id, title: step.title } })

    const done = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P9', done: true, completed_at: '2026-12-06T12:00:00Z' })
    const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P8', title: 'Лишний шаг' })

    const updated = withAdvancedSteps(task, done, next)

    expect(updated).toBe(task)
    expect(updated.steps).toEqual([step])
    expect(updated.current_step).toEqual({ id: step.id, title: step.title })
  })
})

describe('withUpdatedStep', () => {
  it('копирует только название и описание на шаг с тем же id', () => {
    const doneStep = stepFixture({
      id: '01J2C3D4E5F6G7H8J9K0M1N2P5',
      title: 'Готовый шаг',
      description: 'Было',
      done: true,
      completed_at: '2026-12-06T12:00:00Z',
    })
    const task = taskFixture({ steps: [doneStep], steps_done: 1, current_step: null })

    // Сервер отвечает сохранённым шагом; правка описания не может
    // передумать выполненность — копируются только тексты.
    const answered = stepFixture({
      id: doneStep.id,
      title: 'Готовый шаг',
      description: 'Стало',
      done: false,
      completed_at: null,
    })

    const updated = withUpdatedStep(task, answered)

    expect(updated.steps[0]?.description).toBe('Стало')
    expect(updated.steps[0]?.done).toBe(true)
    expect(updated.steps[0]?.completed_at).toBe('2026-12-06T12:00:00Z')
    expect(updated.steps_done).toBe(1)
    expect(updated.current_step).toBeNull()
  })

  it('ведёт current_step.title за переименованным текущим шагом', () => {
    const task = taskFixture({ steps: [stepFixture()] })
    const answered = stepFixture({ title: 'Ответить на письмо и приложить файл' })

    const updated = withUpdatedStep(task, answered)

    expect(updated.current_step).toEqual({ id: answered.id, title: 'Ответить на письмо и приложить файл' })
  })

  it('не трогает исходный документ и другие шаги цепочки', () => {
    const doneStep = stepFixture({
      id: '01J2C3D4E5F6G7H8J9K0M1N2P5',
      title: 'Готовый шаг',
      done: true,
      completed_at: '2026-12-06T12:00:00Z',
    })
    const current = stepFixture()
    const task = taskFixture({ steps: [doneStep, current], steps_done: 1 })

    const updated = withUpdatedStep(task, stepFixture({ description: 'Пояснение' }))

    expect(updated.steps[0]?.title).toBe('Готовый шаг')
    expect(updated.steps[1]?.description).toBe('Пояснение')
    expect(updated.updated_at).toBe(task.updated_at)
    expect(task.steps[1]?.description).toBe('')
    expect(updated).not.toBe(task)
  })
})

describe('withUndoAdvance', () => {
  it('возвращает шаг в открытое состояние и убирает следующий из цепочки', () => {
    const done = stepFixture({ done: true, completed_at: '2026-12-06T11:00:00Z' })
    const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', title: 'Ответить на письмо' })
    const task = taskFixture({
      steps: [done, next],
      steps_done: 1,
      current_step: { id: next.id, title: next.title },
    })

    const restored = stepFixture({ id: done.id, done: false, completed_at: null })

    const updated = withUndoAdvance(task, restored)

    expect(updated.steps).toEqual([restored])
    expect(updated.steps[0].done).toBe(false)
    expect(updated.steps[0].completed_at).toBeNull()
    expect(updated.current_step).toEqual({ id: done.id, title: done.title })
    expect(updated.steps_done).toBe(0)
  })

  it('отрезает только следующий шаг, не трогая более старые выполненные', () => {
    const oldest = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', done: true, completed_at: '2026-12-06T10:00:00Z' })
    const middle = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', done: true, completed_at: '2026-12-06T11:00:00Z' })
    const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P7', title: 'Ответить на письмо' })
    const task = taskFixture({
      steps: [oldest, middle, next],
      steps_done: 2,
      current_step: { id: next.id, title: next.title },
    })

    const restored = stepFixture({ id: middle.id, done: false, completed_at: null })

    const updated = withUndoAdvance(task, restored)

    expect(updated.steps).toEqual([oldest, restored])
    expect(updated.steps_done).toBe(1)
    expect(updated.current_step).toEqual({ id: middle.id, title: middle.title })
  })

  it('не меняет исходный документ и не двигает updated_at', () => {
    const done = stepFixture({ done: true, completed_at: '2026-12-06T11:00:00Z' })
    const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', title: 'Ответить на письмо' })
    const task = taskFixture({ steps: [done, next], steps_done: 1 })

    const restored = stepFixture({ id: done.id, done: false, completed_at: null })

    const updated = withUndoAdvance(task, restored)

    expect(task.steps).toEqual([done, next])
    expect(updated.updated_at).toBe(task.updated_at)
    expect(updated).not.toBe(task)
  })

  it('шаг, которого в цепочке нет, документ не меняет', () => {
    const done = stepFixture({ done: true, completed_at: '2026-12-06T11:00:00Z' })
    const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', title: 'Ответить на письмо' })
    const task = taskFixture({ steps: [done, next], steps_done: 1 })

    const stranger = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P8' })

    const updated = withUndoAdvance(task, stranger)

    expect(updated).toBe(task)
  })
})
