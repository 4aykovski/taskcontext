import type { Relation, RelationType } from '@/model'
import { describe, expect, it } from 'bun:test'
import { ConflictError, FIELD_RULE_TEXTS, ValidationError } from '@/model'
import { epicWouldCycle, hasRelation, relationEndpoints, relationExplanation, relationIdOf } from './relations'
import { createTask, touchTask } from './task'
import { fixture, T1 } from './test-helpers'

const CURRENT = '01ARZ3NDEKTSV4RRFFQ6G00001'
const TARGET = '01ARZ3NDEKTSV4RRFFQ6G00002'
const THIRD = '01ARZ3NDEKTSV4RRFFQ6G00003'

/** Значение вне трёх известных типов: правило его ловит в рантайме, компилятор не пропустит. */
const UNKNOWN_TYPE = 'sibling' as RelationType

/** Ребро для правил: тройка «тип, откуда, куда». */
function edge(type: Relation['type'], from: string, to: string): Relation {
  return { id: relationIdOf(type, from, to), from_id: from, to_id: to, type, created_at: null, explanation: null }
}

describe('relationEndpoints — правила полей заявки', () => {
  it('эпик: источник — текущая при флаге, иначе — выбранная', () => {
    expect(relationEndpoints(CURRENT, { target_id: TARGET, type: 'epic', current_is_source: true }))
      .toEqual({ from_id: CURRENT, to_id: TARGET, type: 'epic' })
    expect(relationEndpoints(CURRENT, { target_id: TARGET, type: 'epic' }))
      .toEqual({ from_id: TARGET, to_id: CURRENT, type: 'epic' })
    expect(relationEndpoints(CURRENT, { target_id: TARGET, type: 'epic', current_is_source: false }))
      .toEqual({ from_id: TARGET, to_id: CURRENT, type: 'epic' })
  })

  it('зависимость: направление выбирается так же, у ключа `blocked_by` хранит блокируемая', () => {
    expect(relationEndpoints(CURRENT, { target_id: TARGET, type: 'blocks', current_is_source: true }))
      .toEqual({ from_id: CURRENT, to_id: TARGET, type: 'blocks' })
    expect(relationEndpoints(CURRENT, { target_id: TARGET, type: 'blocks' }))
      .toEqual({ from_id: TARGET, to_id: CURRENT, type: 'blocks' })
  })

  it('связана с: источник всегда текущая, флаг не влияет', () => {
    expect(relationEndpoints(CURRENT, { target_id: TARGET, type: 'relates', current_is_source: true }))
      .toEqual({ from_id: CURRENT, to_id: TARGET, type: 'relates' })
    expect(relationEndpoints(CURRENT, { target_id: TARGET, type: 'relates', current_is_source: false }))
      .toEqual({ from_id: CURRENT, to_id: TARGET, type: 'relates' })
  })

  it('самосвязь — текст по полю `target_id`, на двух языках', () => {
    try {
      relationEndpoints(CURRENT, { target_id: CURRENT, type: 'relates' })
      throw new Error('ожидали ValidationError')
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(ValidationError)
      const error = cause as ValidationError
      expect(error.fields.target_id).toEqual({
        ru: 'Задача не может быть связана сама с собой',
        en: 'A task cannot be related to itself',
      })
    }
  })

  it('неизвестный тип — текст по полю `type`', () => {
    try {
      relationEndpoints(CURRENT, { target_id: TARGET, type: UNKNOWN_TYPE })
      throw new Error('ожидали ValidationError')
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(ValidationError)
      const error = cause as ValidationError
      expect(error.fields.type).toEqual({ ru: 'Неизвестный тип связи', en: 'Unknown relation type' })
    }
  })

  it('нарушения собираются по всем полям сразу', () => {
    try {
      relationEndpoints(CURRENT, { target_id: CURRENT, type: UNKNOWN_TYPE })
      throw new Error('ожидали ValidationError')
    }
    catch (cause) {
      const error = cause as ValidationError
      expect(Object.keys(error.fields).sort()).toEqual(['target_id', 'type'])
    }
  })
})

describe('hasRelation', () => {
  it('та же тройка — дубль', () => {
    const edges = [edge('epic', TARGET, CURRENT)]
    expect(hasRelation(edges, TARGET, CURRENT, 'epic')).toBe(true)
    expect(hasRelation(edges, CURRENT, TARGET, 'epic')).toBe(false)
  })

  it('обратная запись `related` — тот же дубль', () => {
    const edges = [edge('relates', TARGET, CURRENT)]
    expect(hasRelation(edges, CURRENT, TARGET, 'relates')).toBe(true)
    expect(hasRelation(edges, TARGET, CURRENT, 'relates')).toBe(true)
    expect(hasRelation(edges, CURRENT, THIRD, 'relates')).toBe(false)
  })
})

describe('epicWouldCycle', () => {
  it('самосвязь замыкает цикл', () => {
    expect(epicWouldCycle([], CURRENT, CURRENT)).toBe(true)
  })

  it('прямое обратное ребро: подзадача не может стать эпиком своего эпика', () => {
    // Существующее ребро: TARGET — эпик CURRENT. Новое: CURRENT — эпик TARGET.
    expect(epicWouldCycle([edge('epic', TARGET, CURRENT)], CURRENT, TARGET)).toBe(true)
  })

  it('цепочка в два шага тоже ловится', () => {
    // TARGET — эпик CURRENT, THIRD — эпик TARGET. Новое: CURRENT — эпик THIRD.
    const edges = [edge('epic', TARGET, CURRENT), edge('epic', THIRD, TARGET)]
    expect(epicWouldCycle(edges, CURRENT, THIRD)).toBe(true)
    // Обратное направление законно: эпик THIRD для CURRENT — вниз по иерархии.
    expect(epicWouldCycle(edges, THIRD, CURRENT)).toBe(false)
  })

  it('несвязанные задачи цикла не дают', () => {
    expect(epicWouldCycle([edge('epic', THIRD, TARGET)], CURRENT, TARGET)).toBe(false)
  })
})

describe('relationIdOf', () => {
  it('id строится из тройки', () => {
    expect(relationIdOf('epic', CURRENT, TARGET)).toBe('epic:01ARZ3NDEKTSV4RRFFQ6G00001:01ARZ3NDEKTSV4RRFFQ6G00002')
  })

  it('для `relates` пара упорядочивается — обратная запись даёт тот же id', () => {
    expect(relationIdOf('relates', CURRENT, TARGET)).toBe(relationIdOf('relates', TARGET, CURRENT))
    expect(relationIdOf('relates', CURRENT, TARGET)).not.toBe(relationIdOf('relates', CURRENT, THIRD))
  })

  it('у направленных типов направление в id сохраняется', () => {
    expect(relationIdOf('blocks', CURRENT, TARGET)).not.toBe(relationIdOf('blocks', TARGET, CURRENT))
  })
})

describe('relationExplanation — нормализация пояснения', () => {
  it('обрезает пробелы по краям', () => {
    expect(relationExplanation('  нужна общая командная строка  ')).toBe('нужна общая командная строка')
  })

  it('пустая строка и строка из одних пробелов — пояснения нет', () => {
    expect(relationExplanation('')).toBeNull()
    expect(relationExplanation('   ')).toBeNull()
  })

  it('200 символов проходят — длина в символах, не байтах', () => {
    expect(relationExplanation('п'.repeat(200))).toBe('п'.repeat(200))
  })

  it('длиннее 200 символов — ValidationError по полю explanation с двуязычным текстом', () => {
    try {
      relationExplanation('п'.repeat(201))
      throw new Error('ожидали ValidationError')
    }
    catch (cause) {
      expect(cause).toBeInstanceOf(ValidationError)
      const error = cause as ValidationError
      expect(error.fields.explanation).toEqual(FIELD_RULE_TEXTS.relation_explanation_max)
    }
  })
})

describe('touchTask', () => {
  it('сдвигает только `updated_at`', () => {
    const { deps, clock } = fixture()
    const task = createTask({ title: 'Задача' }, deps)
    const before = task.updated_at

    clock.set(T1)
    const touched = touchTask(task, deps)

    expect(touched.updated_at).toBe(T1)
    expect(touched.created_at).toBe(before)
    // Входной документ не тронут.
    expect(task.updated_at).toBe(before)
  })
})

describe('конфликтные коды прежнего API доступны текстам', () => {
  it('relation_exists и epic_cycle несут двуязычные тексты', () => {
    expect(new ConflictError('relation_exists').text).toEqual({
      ru: 'Такая связь между этими задачами уже есть',
      en: 'This relation between the tasks already exists',
    })
    expect(new ConflictError('epic_cycle').text.ru).toBe('Связь «эпик» не может замкнуть цикл')
  })
})
