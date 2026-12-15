import type { Task, TaskCard } from '@/model'
import { describe, expect, it } from 'bun:test'
import {
  buildFacets,
  buildListPage,
  buildStatusCounts,
  filterCards,
  pageSlice,
  searchCards,
  sortCards,
  splitSearchWords,
  toCard,
} from './query'

/** Минимальный документ задачи: остальное — нейтральные значения по умолчанию. */
function task(overrides: Partial<Task> & Pick<Task, 'id' | 'title'>): Task {
  return {
    focus: '',
    category: null,
    tags: [],
    deadline: null,
    status: 'active',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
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

const ids = (cards: TaskCard[]) => cards.map(card => card.id)

describe('Карточка задачи', () => {
  it('несёт поля документа с вычисляемыми значениями и без дочерних списков', () => {
    const doc = task({
      id: '01ARZ3NDEKTSV4RRFFQ6G9W9Q0',
      title: 'Сводка',
      category: 'TaskContext',
      tags: ['ui'],
      deadline: '2026-12-12',
      completed_at: '2026-12-02T09:00:00Z',
      steps_done: 3,
      open_questions: 2,
      current_step: { id: 's1', title: 'Описать поведение' },
      steps: [{ id: 's1', task_id: 't', title: '', description: '', done: false, started_at: '', completed_at: null }],
      notes: [{ id: 'n1', text: '', created_at: '', updated_at: '' }],
    })

    const card = toCard(doc)

    expect(card).toEqual({
      id: '01ARZ3NDEKTSV4RRFFQ6G9W9Q0',
      title: 'Сводка',
      focus: '',
      category: 'TaskContext',
      tags: ['ui'],
      deadline: '2026-12-12',
      status: 'active',
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
      completed_at: '2026-12-02T09:00:00Z',
      archived_at: null,
      current_step: { id: 's1', title: 'Описать поведение' },
      steps_done: 3,
      open_questions: 2,
      is_epic: false,
      relations_count: 0,
    })
    expect('steps' in card).toBe(false)
  })
})

describe('Счётчики статусов', () => {
  it('три статуса без всяких фильтров', () => {
    const counts = buildStatusCounts([
      task({ id: 'a', title: 'a', status: 'active' }),
      task({ id: 'b', title: 'b', status: 'active' }),
      task({ id: 'c', title: 'c', status: 'completed' }),
      task({ id: 'd', title: 'd', status: 'archived' }),
    ])

    expect(counts).toEqual({ active: 2, completed: 1, archived: 1 })
  })
})

describe('Фильтры списка', () => {
  const docs = [
    task({ id: 'a', title: 'a', category: 'Работа', tags: ['срочно', 'дом'] }),
    task({ id: 'b', title: 'b', category: 'Дом', tags: ['дом'] }),
    task({ id: 'c', title: 'c', category: null, tags: [] }),
    task({ id: 'd', title: 'd', status: 'completed', category: 'Работа' }),
  ]

  it('статус всегда в фильтре', () => {
    expect(ids(filterCards(docs.map(toCard), { status: 'completed' }))).toEqual(['d'])
  })

  it('категория — точное совпадение и «И» с тегами', () => {
    expect(ids(filterCards(docs.map(toCard), { status: 'active', category: 'Работа' }))).toEqual(['a'])
    expect(ids(filterCards(docs.map(toCard), { status: 'active', category: 'Работа', tag: ['дом', 'нет'] }))).toEqual(['a'])
    expect(ids(filterCards(docs.map(toCard), { status: 'active', category: 'Работа', tag: ['нет'] }))).toEqual([])
  })

  it('теги — «ИЛИ»: задача несёт хотя бы один из них', () => {
    expect(ids(filterCards(docs.map(toCard), { status: 'active', tag: ['дом'] }))).toEqual(['a', 'b'])
    expect(ids(filterCards(docs.map(toCard), { status: 'active', tag: [] }))).toEqual(['a', 'b', 'c'])
  })

  it('пустая строка категории — «без фильтра», как в сервисе Go', () => {
    expect(ids(filterCards(docs.map(toCard), { status: 'active', category: '' }))).toEqual(['a', 'b', 'c'])
  })
})

describe('Порядок списка', () => {
  it('updated — свежее сверху, при равенстве id по алфавиту', () => {
    const docs = [
      task({ id: 'b', title: 'b', updated_at: '2026-12-02T10:00:00Z' }),
      task({ id: 'a', title: 'a', updated_at: '2026-12-03T10:00:00Z' }),
      task({ id: 'c', title: 'c', updated_at: '2026-12-02T10:00:00Z' }),
    ]

    expect(ids(sortCards(docs.map(toCard), 'updated'))).toEqual(['a', 'b', 'c'])
  })

  it('смешанные формы времени сортируются по моменту, а не по строке', () => {
    const docs = [
      task({ id: 'slow', title: 's', updated_at: '2026-12-02T10:12:30Z' }),
      task({ id: 'short', title: 'h', updated_at: '2026-12-02T10:12Z' }),
    ]

    expect(ids(sortCards(docs.map(toCard), 'updated'))).toEqual(['slow', 'short'])
  })

  it('deadline — по возрастанию, без дедлайна в конце, при равенстве id', () => {
    const docs = [
      task({ id: 'n', title: 'n', deadline: null }),
      task({ id: 'b', title: 'b', deadline: '2026-12-10' }),
      task({ id: 'a', title: 'a', deadline: '2026-12-01' }),
      task({ id: 'c', title: 'c', deadline: '2026-12-10' }),
    ]

    expect(ids(sortCards(docs.map(toCard), 'deadline'))).toEqual(['a', 'b', 'c', 'n'])
  })
})

describe('Страница списка', () => {
  const docs = Array.from({ length: 5 }, (_, i) => task({ id: `t${i}`, title: `t${i}` }))

  it('страница вырезается из отсортированного набора', () => {
    expect(pageSlice(docs.map(toCard), 2, 2).map(card => card.id)).toEqual(['t2', 't3'])
  })

  it('страница за концом набора — пустая', () => {
    expect(pageSlice(docs.map(toCard), 99, 2)).toEqual([])
  })

  it('полный ответ: страница, честный total и счётчики без фильтров', () => {
    const docs2 = [
      task({ id: 'a', title: 'a', status: 'active', category: 'Работа' }),
      task({ id: 'b', title: 'b', status: 'completed' }),
      task({ id: 'c', title: 'c', status: 'archived', category: 'Работа' }),
    ]

    const page = buildListPage(docs2, { status: 'active', sort: 'updated', page: 1, limit: 50 })

    expect(page.items.map(card => card.id)).toEqual(['a'])
    expect(page.total).toBe(1)
    expect(page.counts).toEqual({ active: 1, completed: 1, archived: 1 })
  })
})

describe('Фасеты', () => {
  const docs = [
    task({ id: 'a', title: 'a', category: 'Работа', tags: ['срочно', 'дом'] }),
    task({ id: 'b', title: 'b', category: 'Дом', tags: ['дом'] }),
    task({ id: 'c', title: 'c', category: null, tags: [] }),
    task({ id: 'd', title: 'd', status: 'completed', category: 'Работа', tags: ['срочно'] }),
  ]

  it('категории и теги по алфавиту с числом задач; пустые не считаются', () => {
    const facets = buildFacets(docs, null)

    expect(facets.categories).toEqual([
      { name: 'Дом', count: 1 },
      { name: 'Работа', count: 2 },
    ])
    expect(facets.tags).toEqual([
      { name: 'дом', count: 2 },
      { name: 'срочно', count: 2 },
    ])
  })

  it('статус сужает оба списка', () => {
    const facets = buildFacets(docs, 'completed')

    expect(facets.categories).toEqual([{ name: 'Работа', count: 1 }])
    expect(facets.tags).toEqual([{ name: 'срочно', count: 1 }])
  })
})

describe('Поиск', () => {
  it('слова режутся по пробелам, пустые не остаются', () => {
    expect(splitSearchWords('  сводка   фильтры\t ')).toEqual(['сводка', 'фильтры'])
    expect(splitSearchWords('   ')).toEqual([])
  })

  it('каждое слово должно войти хотя бы в одно поле', () => {
    const docs = [
      task({ id: 'both', title: 'Сводка задач', focus: 'Разобрать задачи за неделю' }),
      task({ id: 'one', title: 'Отчёт недели', focus: 'Сводка и фильтры' }),
    ]

    expect(ids(searchCards(docs, ['сводка'], 8))).toEqual(['both', 'one'])
    expect(ids(searchCards(docs, ['сводка', 'задач'], 8))).toEqual(['both'])
    expect(ids(searchCards(docs, ['сводка', 'квант'], 8))).toEqual([])
  })

  it('регистр не мешает — обе азбуки', () => {
    const docs = [
      task({ id: 'cyr', title: 'Дизайн сводки' }),
      task({ id: 'lat', title: 'Deploy план' }),
    ]

    expect(ids(searchCards(docs, ['ДИЗАЙН'], 8))).toEqual(['cyr'])
    expect(ids(searchCards(docs, ['СВОДКИ'], 8))).toEqual(['cyr'])
    expect(ids(searchCards(docs, ['DEPLOY'], 8))).toEqual(['lat'])
    expect(ids(searchCards(docs, ['План'], 8))).toEqual(['lat'])
  })

  it('слово находят название, фокус, категория, тег и текущий шаг', () => {
    const docs = [
      task({ id: 'title', title: 'Цикада поёт в саду' }),
      task({ id: 'focus', title: 'Наблюдение', focus: 'Стрекоза у пруда' }),
      task({ id: 'category', title: 'Колония', category: 'Муравейник' }),
      task({ id: 'tag', title: 'Скачки', tags: ['Кузнечик'] }),
      task({ id: 'step', title: 'Инструменты', current_step: { id: 's', title: 'Богомол' } }),
    ]

    expect(ids(searchCards(docs, ['цикада'], 8))).toEqual(['title'])
    expect(ids(searchCards(docs, ['стрекоза'], 8))).toEqual(['focus'])
    expect(ids(searchCards(docs, ['муравейник'], 8))).toEqual(['category'])
    expect(ids(searchCards(docs, ['кузнечик'], 8))).toEqual(['tag'])
    expect(ids(searchCards(docs, ['богомол'], 8))).toEqual(['step'])
  })

  it('тексты заметок и описаний шагов не ищутся', () => {
    const doc = task({
      id: 'hidden',
      title: 'Конденсатор',
      current_step: { id: 's', title: 'Проверить кран' },
      steps: [{
        id: 's',
        task_id: 'hidden',
        title: 'Проверить кран',
        description: 'Слово водопровод спрятано в описании шага',
        done: false,
        started_at: '',
        completed_at: null,
      }],
      notes: [{ id: 'n', text: 'Слово водопровод спрятано в заметке', created_at: '', updated_at: '' }],
    })

    expect(searchCards([doc], ['водопровод'], 8)).toEqual([])
    expect(ids(searchCards([doc], ['кран'], 8))).toEqual(['hidden'])
  })

  it('ранг: начало названия выше вхождения, вхождение выше остальных', () => {
    const docs = [
      task({ id: 'prefix', title: 'Фильтры сводки' }),
      task({ id: 'inside', title: 'Мои фильтры недели' }),
      task({ id: 'other', title: 'Сортировка', focus: 'Настроить фильтры категорий' }),
    ]

    expect(ids(searchCards(docs, ['фильтры'], 8))).toEqual(['prefix', 'inside', 'other'])
  })

  it('при равном ранге первым идёт свежее изменение', () => {
    const docs = [
      task({ id: 'first', title: 'Гантель одна', updated_at: '2026-12-01T10:00:00Z' }),
      task({ id: 'second', title: 'Гантель два', updated_at: '2026-12-02T10:00:00Z' }),
    ]

    expect(ids(searchCards(docs, ['гантель'], 8))).toEqual(['second', 'first'])
  })

  it('все статусы в одном пространстве поиска, лимит режет выдачу', () => {
    const docs = [
      task({ id: 'a', title: 'Терминал порта' }),
      task({ id: 'b', title: 'Терминал стока', status: 'completed' }),
      task({ id: 'c', title: 'Терминал склада', status: 'archived' }),
    ]

    expect(ids(searchCards(docs, ['терминал'], 2))).toEqual(['a', 'b'])
  })

  it('завершённая цепочка не даёт поля «текущий шаг»', () => {
    const done = task({
      id: 'done',
      title: 'Наблюдение',
      current_step: null,
      steps: [{ id: 's', task_id: 'done', title: 'Богомол', description: '', done: true, started_at: '', completed_at: '2026-12-01T10:00:00Z' }],
    })

    expect(searchCards([done], ['богомол'], 8)).toEqual([])
  })
})
