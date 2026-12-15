import type { Fixture } from './test-helpers'
import type { ConflictCode, Step, Task } from '@/model'
import { describe, expect, it } from 'bun:test'
import { ConflictError, FIELD_RULE_TEXTS, NotFoundError, ValidationError } from '@/model'
import { addFirstStep, advanceStep, undoAdvanceStep, updateStep } from './steps'
import { createTask } from './task'
import { fixture, T0, T1, T2 } from './test-helpers'

/** Кириллическая строка заданной длины в символах. */
const ru = (n: number): string => 'я'.repeat(n)

/** Свежая задача без шагов фикстуры. */
function emptyTask(): { task: Task, fx: Fixture } {
  const fx = fixture()
  return { task: createTask({ title: 'Разобрать входящие' }, fx.deps), fx }
}

/** Задача с одним текущим шагом: первый шаг создан в T0. */
function openChain(): { task: Task, stepId: string, fx: Fixture } {
  const { task, fx } = emptyTask()
  const moved = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
  return { task: moved.task, stepId: moved.step.id, fx }
}

/** Каноническая пара «выполненный + текущий» — как фикстура Go-тестов: первый шаг завершён вручную. */
function chainWithDoneAndOpen(): { task: Task, doneId: string, openId: string, fx: Fixture } {
  const { task, fx } = emptyTask()
  const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
  // Фикстура: завершаем первый шаг руками, как в Go-тестах, — домен такого хода не даёт.
  const done: Step = { ...first.step, done: true, completed_at: T1 }
  const manual: Task = { ...first.task, steps: [done], current_step: null, steps_done: 1 }
  const second = addFirstStep(manual, { title: 'Ответить на письмо' }, fx.deps)
  return { task: second.task, doneId: done.id, openId: second.step.id, fx }
}

describe('addFirstStep — первый шаг цепочки', () => {
  it('называет первый шаг — он становится текущим — и двигает updated_at одним чтением часов', () => {
    const { task, fx } = emptyTask()

    const moved = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)

    expect(moved.step.id).toBe(fx.ids()[1])
    expect(moved.step.task_id).toBe(task.id)
    expect(moved.step.title).toBe('Прочитать письмо')
    expect(moved.step.description).toBe('')
    expect(moved.step.done).toBe(false)
    expect(moved.step.completed_at).toBeNull()
    expect(moved.step.started_at).toBe(T0)
    expect(moved.task.updated_at).toBe(T0)
    expect(moved.task.current_step).toEqual({ id: moved.step.id, title: 'Прочитать письмо' })
    expect(moved.task.steps_done).toBe(0)
  })

  it('второй первый шаг — конфликт open_step_exists, документ не тронут', () => {
    const { task, fx } = openChain()

    try {
      addFirstStep(task, { title: 'Ответить на письмо' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect(error).toBeInstanceOf(ConflictError)
      expect((error as ConflictError).code).toBe('open_step_exists')
    }
    expect(task.steps).toHaveLength(1)
    expect(task.steps[0].title).toBe('Прочитать письмо')
    expect(task.updated_at).toBe(T0)
  })

  it('после выполненных шагов текущий становится последним — каноническая форма', () => {
    const { task } = chainWithDoneAndOpen()

    expect(task.steps).toHaveLength(2)
    expect(task.steps[0].done).toBe(true)
    expect(task.steps[1].done).toBe(false)
    expect(task.steps[1].title).toBe('Ответить на письмо')
    expect(task.current_step?.id).toBe(task.steps[1].id)
    expect(task.updated_at).toBe(T0)
  })

  it('название проверяется до конфликта: пустое название при текущем шаге — title_required, не 409', () => {
    const { task, fx } = openChain()

    try {
      addFirstStep(task, { title: '   ' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect(error).toBeInstanceOf(ValidationError)
      expect((error as ValidationError).fields.title).toEqual(FIELD_RULE_TEXTS.step_title_required)
    }
  })

  it('название длиннее 300 рун — step_title_max', () => {
    const { task, fx } = emptyTask()

    try {
      addFirstStep(task, { title: ru(301) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.title).toEqual(FIELD_RULE_TEXTS.step_title_max)
    }
  })

  it('название хранится обрезанным; 300 рун с краями проходят после обрезки', () => {
    const { task, fx } = emptyTask()

    const moved = addFirstStep(task, { title: `  ${ru(300)}  ` }, fx.deps)

    expect(moved.step.title).toBe(ru(300))
  })
})

describe('advanceStep — завершение шага и следующий', () => {
  it('завершает названный шаг и открывает следующий одним ходом: один момент на всех', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)

    const moved = advanceStep(first.task, first.step.id, { next_title: 'Ответить на письмо' }, fx.deps)

    expect(moved.done.id).toBe(first.step.id)
    expect(moved.done.done).toBe(true)
    expect(moved.done.completed_at).toBe(T0)
    expect(moved.next.id).toBe(fx.ids()[2])
    expect(moved.next.task_id).toBe(task.id)
    expect(moved.next.title).toBe('Ответить на письмо')
    expect(moved.next.done).toBe(false)
    expect(moved.next.started_at).toBe(T0)
    expect(moved.next.completed_at).toBeNull()
    expect(moved.task.updated_at).toBe(T0)
    expect(moved.task.steps).toHaveLength(2)
    expect(moved.task.steps_done).toBe(1)
    expect(moved.task.current_step?.id).toBe(moved.next.id)
  })

  it('повторный ход ведёт цепочку дальше: выполненные идут подряд, текущий последний', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
    const second = advanceStep(first.task, first.step.id, { next_title: 'Ответить на письмо' }, fx.deps)
    fx.clock.set(T1)
    const third = advanceStep(second.task, second.next.id, { next_title: 'Закрыть вопрос' }, fx.deps)

    expect(third.task.steps).toHaveLength(3)
    expect(third.task.steps[0].done).toBe(true)
    expect(third.task.steps[1].done).toBe(true)
    expect(third.task.steps[1].completed_at).toBe(T1)
    expect(third.task.steps[2].done).toBe(false)
    expect(third.task.steps[2].title).toBe('Закрыть вопрос')
    expect(third.task.steps_done).toBe(2)
    expect(third.task.updated_at).toBe(T1)
  })

  it('повторный advance по завершённому шагу — step_already_completed, документ не тронут', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
    const second = advanceStep(first.task, first.step.id, { next_title: 'Ответить на письмо' }, fx.deps)

    try {
      advanceStep(second.task, first.step.id, { next_title: 'Повторно' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('step_already_completed')
    }
    expect(second.task.steps).toHaveLength(2)
    expect(second.task.steps[1].title).toBe('Ответить на письмо')
    expect(second.task.updated_at).toBe(T0)
  })

  it('чужой или неизвестный id шага — NotFoundError «Шаг не найден»', () => {
    const { task, fx } = openChain()

    expect(() => advanceStep(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', { next_title: 'Ответить' }, fx.deps))
      .toThrow(NotFoundError)
    try {
      advanceStep(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', { next_title: 'Ответить' }, fx.deps)
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Шаг не найден')
    }
    expect(task.steps).toHaveLength(1)
    expect(task.updated_at).toBe(T0)
  })

  it('пустая цепочка — NotFoundError: завершать нечего', () => {
    const { task, fx } = emptyTask()

    try {
      advanceStep(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', { next_title: 'Ответить' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Шаг не найден')
    }
    expect(task.steps).toHaveLength(0)
  })

  it('название следующего проверяется до конфликта: пустое next_title на завершённом шаге — валидация, не 409', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
    const second = advanceStep(first.task, first.step.id, { next_title: 'Ответить на письмо' }, fx.deps)

    try {
      advanceStep(second.task, first.step.id, { next_title: '' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect(error).toBeInstanceOf(ValidationError)
      expect((error as ValidationError).fields.next_title).toEqual(FIELD_RULE_TEXTS.step_title_required)
      expect((error as ValidationError).fields.next_title).toBeDefined()
    }
  })

  it('next_title хранится обрезанным', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)

    const moved = advanceStep(first.task, first.step.id, { next_title: '  Ответить на письмо  ' }, fx.deps)

    expect(moved.next.title).toBe('Ответить на письмо')
  })

  it('next_title длиннее 300 рун — step_title_max под полем next_title', () => {
    const { task, fx } = openChain()

    try {
      advanceStep(task, task.steps[0].id, { next_title: ru(301) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.next_title).toEqual(FIELD_RULE_TEXTS.step_title_max)
    }
  })

  it('входной документ не мутируется', () => {
    const { task, fx } = openChain()
    const before = structuredClone(task)

    const moved = advanceStep(task, task.steps[0].id, { next_title: 'Ответить на письмо' }, fx.deps)

    expect(task).toEqual(before)
    expect(moved.task.steps).toHaveLength(2)
  })
})

describe('undoAdvanceStep — отмена хода', () => {
  it('возвращает шаг в незавершённые и срезает следующий: updated_at — момент отмены', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
    const moved = advanceStep(first.task, first.step.id, { next_title: 'Ответить на письмо' }, fx.deps)
    fx.clock.set(T1)

    const undone = undoAdvanceStep(moved.task, first.step.id, fx.deps)

    expect(undone.task.steps).toHaveLength(1)
    expect(undone.step.id).toBe(first.step.id)
    expect(undone.step.done).toBe(false)
    expect(undone.step.completed_at).toBeNull()
    expect(undone.task.steps_done).toBe(0)
    expect(undone.task.current_step?.id).toBe(first.step.id)
    expect(undone.task.updated_at).toBe(T1)
  })

  it('advance и undo — точный реверс: тот же шаг, исходный started_at', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
    const moved = advanceStep(first.task, first.step.id, { next_title: 'Ответить на письмо' }, fx.deps)
    fx.clock.set(T1)

    const undone = undoAdvanceStep(moved.task, first.step.id, fx.deps)

    expect(undone.task.steps[0].id).toBe(first.step.id)
    expect(undone.task.steps[0].title).toBe('Прочитать письмо')
    expect(undone.task.steps[0].started_at).toBe(T0)
  })

  it('таблица конфликтов отмены', () => {
    const cases: Array<{ name: string, seed: (fx: Fixture) => { task: Task, stepId: string }, code: ConflictCode }> = [
      {
        name: 'следующий шаг уже завершён — next_step_completed',
        seed: (fx) => {
          const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
          const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
          const second = advanceStep(first.task, first.step.id, { next_title: 'Ответить на письмо' }, fx.deps)
          const third = advanceStep(second.task, second.next.id, { next_title: 'Закрыть вопрос' }, fx.deps)
          return { task: third.task, stepId: first.step.id }
        },
        code: 'next_step_completed',
      },
      {
        name: 'незавершённый шаг — step_not_completed',
        seed: (fx) => {
          const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
          const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
          const second = advanceStep(first.task, first.step.id, { next_title: 'Ответить на письмо' }, fx.deps)
          return { task: second.task, stepId: second.next.id }
        },
        code: 'step_not_completed',
      },
      {
        name: 'единственный шаг цепочки — step_not_completed',
        seed: (fx) => {
          const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
          const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
          return { task: first.task, stepId: first.step.id }
        },
        code: 'step_not_completed',
      },
    ]

    for (const { name, seed, code } of cases) {
      const fx = fixture()
      const { task, stepId } = seed(fx)
      const before = task.updated_at

      try {
        undoAdvanceStep(task, stepId, fx.deps)
        expect.unreachable()
      }
      catch (error) {
        expect(error, name).toBeInstanceOf(ConflictError)
        expect((error as ConflictError).code, name).toBe(code)
      }
      expect(task.updated_at, name).toBe(before)
    }
  })

  it('чужой id шага — NotFoundError, документ не тронут', () => {
    const { task, fx } = openChain()

    try {
      undoAdvanceStep(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Шаг не найден')
    }
    expect(task.updated_at).toBe(T0)
    expect(task.steps).toHaveLength(1)
  })
})

describe('updateStep — правка шага', () => {
  it('переименовывает текущий шаг: updated_at двигается, started_at не трогается', () => {
    const { task, openId, fx } = chainWithDoneAndOpen()
    fx.clock.set(T2)

    const moved = updateStep(task, openId, { title: 'Ответить на письмо и приложить файл' }, fx.deps)

    const open = moved.task.steps.find(step => step.id === openId)!
    expect(open.title).toBe('Ответить на письмо и приложить файл')
    expect(open.started_at).toBe(T0)
    expect(moved.task.updated_at).toBe(T2)
  })

  it('переименование выполненного шага — step_already_completed, документ не тронут', () => {
    const { task, doneId, fx } = chainWithDoneAndOpen()

    try {
      updateStep(task, doneId, { title: 'Переписать прошлое' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('step_already_completed')
    }
    expect(task.steps[0].title).toBe('Прочитать письмо')
    expect(task.updated_at).toBe(T0)
  })

  it('описание принимает любой шаг: у выполненного завершение не трогается', () => {
    const { task, doneId, fx } = chainWithDoneAndOpen()
    fx.clock.set(T2)

    const moved = updateStep(task, doneId, { description: 'Выяснили: письмо не пришло' }, fx.deps)

    const done = moved.task.steps.find(step => step.id === doneId)!
    expect(done.description).toBe('Выяснили: письмо не пришло')
    expect(done.done).toBe(true)
    expect(done.completed_at).toBe(T1)
    expect(moved.task.updated_at).toBe(T2)
  })

  it('название хранится обрезанным, описание — как набрано', () => {
    const { task, openId, fx } = chainWithDoneAndOpen()

    const moved = updateStep(task, openId, { title: '  Ответить на письмо  ', description: '  выяснили  ' }, fx.deps)

    const open = moved.task.steps.find(step => step.id === openId)!
    expect(open.title).toBe('Ответить на письмо')
    expect(open.description).toBe('  выяснили  ')
  })

  it('выполненному шагу с названием и описанием сразу — конфликт, описания не будет', () => {
    const { task, doneId, fx } = chainWithDoneAndOpen()

    try {
      updateStep(task, doneId, { title: 'Переписать прошлое', description: 'Не должно попасть' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('step_already_completed')
    }
    expect(task.steps[0].description).toBe('')
  })

  it('правила полей — только присутствующие поля: пустое название, длинное название, длинное описание', () => {
    const { task, openId, fx } = chainWithDoneAndOpen()

    try {
      updateStep(task, openId, { title: '   ' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.title).toEqual(FIELD_RULE_TEXTS.step_title_required)
    }

    try {
      updateStep(task, openId, { title: ru(301) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.title).toEqual(FIELD_RULE_TEXTS.step_title_max)
    }

    try {
      updateStep(task, openId, { description: ru(10001) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.description).toEqual(FIELD_RULE_TEXTS.step_description_max)
    }
  })

  it('пустое описание — законная очистка', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = addFirstStep(task, { title: 'Прочитать письмо' }, fx.deps)
    const described = updateStep(first.task, first.step.id, { description: 'Черновик' }, fx.deps)

    const moved = updateStep(described.task, described.step.id, { description: '' }, fx.deps)

    expect(moved.step.description).toBe('')
    expect(moved.task.updated_at).toBe(T0)
  })

  it('патч без изменений не двигает updated_at', () => {
    const { task, openId, fx } = chainWithDoneAndOpen()

    const untouched = updateStep(task, openId, {}, fx.deps)
    expect(untouched.task.updated_at).toBe(T0)

    const same = updateStep(untouched.task, openId, { title: 'Ответить на письмо' }, fx.deps)
    expect(same.task.updated_at).toBe(T0)
  })

  it('неизвестный шаг — NotFoundError; правила полей проверяются раньше поиска', () => {
    const { task, fx } = openChain()

    try {
      updateStep(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', { title: 'Никто не увидит' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Шаг не найден')
    }
    expect(task.updated_at).toBe(T0)

    try {
      updateStep(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', { title: '   ' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect(error).toBeInstanceOf(ValidationError)
    }
  })

  it('входной документ не мутируется', () => {
    const { task, openId, fx } = chainWithDoneAndOpen()
    const before = structuredClone(task)

    updateStep(task, openId, { title: 'Другое название' }, fx.deps)

    expect(task).toEqual(before)
  })
})
