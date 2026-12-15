import type { Fixture } from './test-helpers'
import type { Task, TaskUpdateRequest } from '@/model'
import { describe, expect, it } from 'bun:test'
import { FIELD_RULE_TEXTS, ValidationError } from '@/model'
import { createTask, updateTask } from './task'
import { fixture, T0, T1, T2, T3 } from './test-helpers'

/** Кириллическая строка заданной длины в символах. */
const ru = (n: number): string => 'я'.repeat(n)

/** Текст поля ошибки совпадает с текстом правила из таблицы модели. */
function expectField(error: ValidationError, field: string, ruleKey: keyof typeof FIELD_RULE_TEXTS): void {
  expect(error.fields[field]).toEqual(FIELD_RULE_TEXTS[ruleKey])
}

/** Свежая задача фикстуры: минимум полей, id и времена — от инъекций. */
function freshTask(): { task: Task, fixture: Fixture } {
  const fx = fixture()
  return { task: createTask({ title: 'Разобрать входящие' }, fx.deps), fixture: fx }
}

describe('createTask — создание задачи', () => {
  it('строит документ: данные заявки, id из генератора, статус — в работе, времена от часов', () => {
    const fx = fixture()

    const task = createTask({
      title: 'Разобрать входящие',
      focus: 'Входящих не больше десяти',
      category: 'работа',
      tags: ['срочно'],
      deadline: '2026-12-31',
    }, fx.deps)

    expect(task.id).toBe(fx.ids()[0])
    expect(task.title).toBe('Разобрать входящие')
    expect(task.focus).toBe('Входящих не больше десяти')
    expect(task.category).toBe('работа')
    expect(task.tags).toEqual(['срочно'])
    expect(task.deadline).toBe('2026-12-31')
    expect(task.status).toBe('active')
    expect(task.created_at).toBe(T0)
    expect(task.updated_at).toBe(T0)
    expect(task.completed_at).toBeNull()
    expect(task.archived_at).toBeNull()
  })

  it('необязательные поля получают значения по умолчанию: пустой фокус, null-категория и дедлайн, пустые теги', () => {
    const fx = fixture()

    const task = createTask({ title: 'Свежая' }, fx.deps)

    expect(task.focus).toBe('')
    expect(task.category).toBeNull()
    expect(task.tags).toEqual([])
    expect(task.deadline).toBeNull()
  })

  it('дочерние списки пусты, вычисляемые значения — нули', () => {
    const fx = fixture()

    const task = createTask({ title: 'Пустые списки' }, fx.deps)

    expect(task.steps).toEqual([])
    expect(task.plan).toEqual([])
    expect(task.notes).toEqual([])
    expect(task.links).toEqual([])
    expect(task.questions).toEqual([])
    expect(task.relations).toEqual([])
    expect(task.current_step).toBeNull()
    expect(task.steps_done).toBe(0)
    expect(task.open_questions).toBe(0)
  })

  it('название хранится обрезанным по краям', () => {
    const fx = fixture()

    const task = createTask({ title: '  Переезд  ' }, fx.deps)

    expect(task.title).toBe('Переезд')
  })

  it('категория и дедлайн пустой строкой означают «нет значения»', () => {
    const fx = fixture()

    const task = createTask({ title: 'Переезд', category: '', deadline: '' }, fx.deps)

    expect(task.category).toBeNull()
    expect(task.deadline).toBeNull()
  })

  it('пустое название — нарушение title_required, документ не строится', () => {
    const fx = fixture()

    expect(() => createTask({ title: '   ' }, fx.deps)).toThrow(ValidationError)
    try {
      createTask({ title: '' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expectField(error as ValidationError, 'title', 'title_required')
    }
    expect(fx.ids()).toEqual([])
  })

  it('название длиннее 200 символов — title_max', () => {
    const fx = fixture()

    try {
      createTask({ title: ru(201) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expectField(error as ValidationError, 'title', 'title_max')
    }
  })

  it('нарушения нескольких полей собираются в одну карту', () => {
    const fx = fixture()

    try {
      createTask({ title: '  ', focus: ru(2001), deadline: 'нет' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      const fields = (error as ValidationError).fields
      expect(Object.keys(fields).sort()).toEqual(['deadline', 'focus', 'title'])
    }
  })

  it('лимит длины считается после обрезки: 200 рун с краями проходят', () => {
    const fx = fixture()

    const task = createTask({ title: `  ${ru(200)}  ` }, fx.deps)

    expect(task.title).toBe(ru(200))
  })
})

describe('updateTask — правка деталей', () => {
  it('меняет только присутствующие поля и двигает updated_at', () => {
    const { task, fixture: fx } = freshTask()
    fx.clock.set(T1)

    const updated = updateTask(task, { title: 'Новое название', focus: 'Новая цель' }, fx.deps)

    expect(updated.title).toBe('Новое название')
    expect(updated.focus).toBe('Новая цель')
    expect(updated.category).toBeNull()
    expect(updated.tags).toEqual([])
    expect(updated.deadline).toBeNull()
    expect(updated.updated_at).toBe(T1)
    expect(updated.created_at).toBe(T0)
  })

  it('теги копируются из заявки: правка массива на месте не меняет документ', () => {
    const fx = fixture()
    const tags = ['срочно']
    const task = createTask({ title: 'Задача', tags }, fx.deps)
    tags.push('дом')
    expect(task.tags).toEqual(['срочно'])

    const patch = ['раз']
    const updated = updateTask(task, { tags: patch }, fx.deps)
    patch.push('два')
    expect(updated.tags).toEqual(['раз'])
  })

  it('полный патч заменяет все поля', () => {
    const { task, fixture: fx } = freshTask()

    const updated = updateTask(task, {
      title: 'Новое название',
      focus: 'Новая цель',
      category: 'учёба',
      tags: ['спринт'],
      deadline: '2027-01-15',
    }, fx.deps)

    expect(updated.category).toBe('учёба')
    expect(updated.tags).toEqual(['спринт'])
    expect(updated.deadline).toBe('2027-01-15')
  })

  it('пустой патч ничего не меняет и не двигает updated_at', () => {
    const { task, fixture: fx } = freshTask()

    const updated = updateTask(task, {}, fx.deps)
    fx.clock.set(T1)
    const after = updateTask(updated, {}, fx.deps)

    expect(after.title).toBe('Разобрать входящие')
    expect(after.updated_at).toBe(T0)
  })

  it('патч с теми же значениями — no-op: updated_at не двигается', () => {
    const fx = fixture()
    const task = createTask({
      title: 'Название',
      focus: 'Цель',
      category: 'работа',
      tags: ['срочно'],
      deadline: '2026-12-31',
    }, fx.deps)

    fx.clock.set(T2)
    const updated = updateTask(task, {
      title: 'Название',
      focus: 'Цель',
      category: 'работа',
      tags: ['срочно'],
      deadline: '2026-12-31',
    }, fx.deps)

    expect(updated.updated_at).toBe(T0)
  })

  it('очищающие значения: пустой фокус, пустая категория без третьего состояния, пустые теги, пустой дедлайн', () => {
    const fx = fixture()
    const task = createTask({
      title: 'Название',
      focus: 'Цель',
      category: 'работа',
      tags: ['срочно'],
      deadline: '2026-12-31',
    }, fx.deps)

    const updated = updateTask(task, { focus: '', category: '', tags: [], deadline: '' }, fx.deps)

    expect(updated.focus).toBe('')
    expect(updated.category).toBeNull()
    expect(updated.tags).toEqual([])
    expect(updated.deadline).toBeNull()
  })

  it('явный null очищает категорию и дедлайн', () => {
    const fx = fixture()
    const task = createTask({
      title: 'Название',
      category: 'работа',
      deadline: '2026-12-31',
    }, fx.deps)

    const updated = updateTask(task, { category: null, deadline: null }, fx.deps)

    expect(updated.category).toBeNull()
    expect(updated.deadline).toBeNull()
  })

  it('название хранится обрезанным, присутствующие поля судятся после обрезки', () => {
    const { task, fixture: fx } = freshTask()

    const updated = updateTask(task, { title: '  Новое название  ' }, fx.deps)

    expect(updated.title).toBe('Новое название')
  })

  it('пустое название — title_required; отказ не меняет документ', () => {
    const { task, fixture: fx } = freshTask()

    try {
      updateTask(task, { title: '   ' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expectField(error as ValidationError, 'title', 'title_required')
    }
    expect(task.title).toBe('Разобрать входящие')
    expect(task.updated_at).toBe(T0)
  })

  it('нарушения полей собираются в одну карту: пустое название и длинный фокус', () => {
    const { task, fixture: fx } = freshTask()

    try {
      updateTask(task, { title: '', focus: ru(2001) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      const fields = (error as ValidationError).fields
      expect(Object.keys(fields).sort()).toEqual(['focus', 'title'])
    }
  })

  it('проверяются только присутствующие поля: длинная категория, повтор тегов, не-дата', () => {
    const { task, fixture: fx } = freshTask()

    try {
      updateTask(task, { category: ru(61) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expectField(error as ValidationError, 'category', 'category_max')
    }

    try {
      updateTask(task, { tags: ['а', 'а'] }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expectField(error as ValidationError, 'tags', 'tags_unique')
    }

    try {
      updateTask(task, { deadline: 'не дата' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expectField(error as ValidationError, 'deadline', 'deadline_format')
    }
  })

  it('входной документ не мутируется', () => {
    const { task, fixture: fx } = freshTask()
    const before: Task = structuredClone(task)

    updateTask(task, { title: 'Другое', focus: 'Другая цель', tags: ['раз'] }, fx.deps)

    expect(task).toEqual(before)
  })
})

describe('updateTask — служебные сценарии обновления', () => {
  const cases: Array<{ name: string, patch: TaskUpdateRequest, moment: string }> = [
    { name: 'название', patch: { title: 'А' }, moment: T1 },
    { name: 'фокус', patch: { focus: 'А' }, moment: T2 },
    { name: 'категория', patch: { category: 'А' }, moment: T3 },
  ]

  for (const { name, patch, moment } of cases) {
    it(`реальное изменение поля «${name}» двигает updated_at к моменту часов`, () => {
      const { task, fixture: fx } = freshTask()
      fx.clock.set(moment)

      const updated = updateTask(task, patch, fx.deps)

      expect(updated.updated_at).toBe(moment)
    })
  }
})
