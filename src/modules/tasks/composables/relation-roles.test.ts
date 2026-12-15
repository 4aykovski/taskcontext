import type { Task, TaskRelation } from '@/model'
import { describe, expect, it } from 'bun:test'
import {
  currentRole,
  describeRelation,
  directionLabel,
  epicJumpTarget,
  isEpicTask,
  isRelationMissing,
  relationCount,
  relationDeleteLabel,
  relationNeighbourTitle,
  relationTypeLabel,
  roleLabel,
  roleMark,
  showsDirection,
} from './relation-roles'

const CURRENT_ID = '01ARZ3NDEKTSV4RRFFQ6G00001'
const OTHER_ID = '01ARZ3NDEKTSV4RRFFQ6G00002'

function relationFixture(overrides: Partial<TaskRelation> = {}): TaskRelation {
  return {
    id: 'relates:01ARZ3NDEKTSV4RRFFQ6G00001:01ARZ3NDEKTSV4RRFFQ6G00002',
    from_id: CURRENT_ID,
    to_id: OTHER_ID,
    type: 'epic',
    explanation: null,
    created_at: null,
    other: {
      id: OTHER_ID,
      title: 'Соседняя задача',
      status: 'active',
      category: null,
    },
    ...overrides,
  }
}

function taskFixture(overrides: Partial<Pick<Task, 'id' | 'relations'>> = {}): Pick<Task, 'id' | 'relations'> {
  return { id: CURRENT_ID, relations: [], ...overrides }
}

describe('currentRole', () => {
  it('эпик: текущая — эпик, когда она источник', () => {
    expect(currentRole('epic', true)).toBe('epic')
    expect(currentRole('epic', false)).toBe('subtask')
  })

  it('зависимость: текущая блокирует или зависит', () => {
    expect(currentRole('blocks', true)).toBe('blocks')
    expect(currentRole('blocks', false)).toBe('depends')
  })

  it('связана с: одна роль при любом направлении', () => {
    expect(currentRole('relates', true)).toBe('relates')
    expect(currentRole('relates', false)).toBe('relates')
  })
})

describe('roleLabel и roleMark', () => {
  it('называют роль и отметку эпика', () => {
    expect(roleLabel('epic', 'ru')).toBe('Эта задача — эпик для')
    expect(roleLabel('subtask', 'ru')).toBe('Входит в эпик')
    expect(roleLabel('blocks', 'ru')).toBe('Блокирует')
    expect(roleLabel('depends', 'ru')).toBe('Зависит от')
    expect(roleLabel('relates', 'ru')).toBe('Связана с')

    expect(roleMark('epic', 'ru')).toBe('Эпик')
    expect(roleMark('subtask', 'ru')).toBe('Подзадача')
    expect(roleMark('blocks', 'ru')).toBeNull()
    expect(roleMark('depends', 'ru')).toBeNull()
    expect(roleMark('relates', 'ru')).toBeNull()
  })

  it('английская локаль называет те же роли', () => {
    expect(roleLabel('epic', 'en')).toBe('This task is the epic of')
    expect(roleLabel('subtask', 'en')).toBe('Belongs to the epic')
    expect(roleMark('subtask', 'en')).toBe('Subtask')
    expect(roleMark('blocks', 'en')).toBeNull()
  })
})

describe('describeRelation', () => {
  it('выводит роль из сырого направления документа', () => {
    const view = describeRelation(relationFixture(), CURRENT_ID, 'ru')

    expect(view.role).toBe('epic')
    expect(view.label).toBe('Эта задача — эпик для')
    expect(view.mark).toBe('Эпик')
  })

  it('на соседней странице то же направление читается как подзадача', () => {
    const view = describeRelation(relationFixture(), OTHER_ID, 'ru')

    expect(view.role).toBe('subtask')
    expect(view.label).toBe('Входит в эпик')
    expect(view.mark).toBe('Подзадача')
  })

  it('зависимость от выбранной задачи', () => {
    const view = describeRelation(relationFixture({ type: 'blocks', from_id: OTHER_ID, to_id: CURRENT_ID }), CURRENT_ID, 'ru')

    expect(view.role).toBe('depends')
    expect(view.label).toBe('Зависит от')
    expect(view.mark).toBeNull()
  })

  it('связана с не зависит от направления', () => {
    const forward = describeRelation(relationFixture({ type: 'relates', from_id: CURRENT_ID, to_id: OTHER_ID }), CURRENT_ID, 'ru')
    const backward = describeRelation(relationFixture({ type: 'relates', from_id: OTHER_ID, to_id: CURRENT_ID }), CURRENT_ID, 'ru')

    expect(forward.role).toBe('relates')
    expect(backward.role).toBe('relates')
    expect(forward.label).toBe('Связана с')
  })
})

describe('relationTypeLabel, showsDirection и directionLabel', () => {
  it('называет тип связи так же, как форма', () => {
    expect(relationTypeLabel('epic', 'ru')).toBe('Эпик')
    expect(relationTypeLabel('blocks', 'ru')).toBe('Зависимость')
    expect(relationTypeLabel('relates', 'ru')).toBe('Связана с')
    expect(relationTypeLabel('epic', 'en')).toBe('Epic')
    expect(relationTypeLabel('blocks', 'en')).toBe('Dependency')
    expect(relationTypeLabel('relates', 'en')).toBe('Related to')
  })

  it('направление нужно эпику и зависимости, но не «связана с»', () => {
    expect(showsDirection('epic')).toBe(true)
    expect(showsDirection('blocks')).toBe(true)
    expect(showsDirection('relates')).toBe(false)
  })

  it('подписи ролей-направлений формы', () => {
    expect(directionLabel('epic', true, 'ru')).toBe('Эта задача — эпик')
    expect(directionLabel('epic', false, 'ru')).toBe('Выбранная — эпик')
    expect(directionLabel('blocks', true, 'ru')).toBe('Эта блокирует')
    expect(directionLabel('blocks', false, 'ru')).toBe('Зависит от выбранной')
    expect(directionLabel('epic', true, 'en')).toBe('This task is the epic')
    expect(directionLabel('blocks', false, 'en')).toBe('Depends on the chosen task')
  })
})

describe('relationCount', () => {
  it('считает связи с обеих сторон', () => {
    expect(relationCount(taskFixture({ relations: [relationFixture(), relationFixture({ id: 'x2', type: 'blocks' })] }))).toBe(2)
  })

  it('на пустом списке даёт ноль', () => {
    expect(relationCount(taskFixture())).toBe(0)
  })
})

describe('isEpicTask', () => {
  it('эпик — когда есть исходящая связь epic', () => {
    expect(isEpicTask(taskFixture({ relations: [relationFixture()] }))).toBe(true)
  })

  it('подзадача без бейджа: входящая связь epic не делает эпиком', () => {
    expect(isEpicTask(taskFixture({ relations: [relationFixture({ from_id: OTHER_ID, to_id: CURRENT_ID })] }))).toBe(false)
  })

  it('зависимость и «связана с» эпиком не делают', () => {
    expect(isEpicTask(taskFixture({ relations: [relationFixture({ type: 'blocks' })] }))).toBe(false)
  })
})

describe('связь с пропавшим соседом', () => {
  const missing = relationFixture({ other: null })

  it('карточка соседа null — показ «задача удалена»', () => {
    expect(isRelationMissing(missing)).toBe(true)
    expect(isRelationMissing(relationFixture())).toBe(false)
    expect(relationNeighbourTitle(missing, 'ru')).toBe('Задача удалена')
    expect(relationNeighbourTitle(relationFixture(), 'ru')).toBe('Соседняя задача')
    expect(relationNeighbourTitle(missing, 'en')).toBe('Task deleted')
  })

  it('кнопка удаления без названия соседа', () => {
    expect(relationDeleteLabel(missing, 'ru')).toBe('Удалить связь')
    expect(relationDeleteLabel(relationFixture(), 'ru')).toBe('Удалить связь с «Соседняя задача»')
    expect(relationDeleteLabel(relationFixture(), 'en')).toBe('Delete relation with “Соседняя задача”')
  })

  it('роль читается и без карточки соседа', () => {
    expect(describeRelation(missing, CURRENT_ID, 'ru').label).toBe('Эта задача — эпик для')
  })
})

describe('epicJumpTarget: переход к эпику на графе (ADR 0013)', () => {
  it('роль подзадачи с живым соседом даёт id эпика', () => {
    const subtask = relationFixture({ from_id: OTHER_ID, to_id: CURRENT_ID })

    expect(epicJumpTarget(subtask, CURRENT_ID)).toBe(OTHER_ID)
  })

  it('роль эпика иконки не даёт — соседняя страница ведёт сама', () => {
    expect(epicJumpTarget(relationFixture(), CURRENT_ID)).toBeNull()
    expect(epicJumpTarget(relationFixture(), OTHER_ID)).toBe(OTHER_ID)
  })

  it('у «задача удалена» иконки нет', () => {
    const missing = relationFixture({ from_id: OTHER_ID, to_id: CURRENT_ID, other: null })

    expect(epicJumpTarget(missing, CURRENT_ID)).toBeNull()
  })

  it('зависимость и «связана с» перехода не дают при любом направлении', () => {
    const blocks = relationFixture({ type: 'blocks', from_id: OTHER_ID, to_id: CURRENT_ID })
    const relates = relationFixture({ type: 'relates', from_id: OTHER_ID, to_id: CURRENT_ID })

    expect(epicJumpTarget(blocks, CURRENT_ID)).toBeNull()
    expect(epicJumpTarget(relates, CURRENT_ID)).toBeNull()
  })
})
