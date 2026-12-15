import { beforeEach, describe, expect, it } from 'bun:test'
import { hideToast, useToast } from '@/shared/ui/toast'
import { cardMenuItems, createCardTransitions } from './card-transitions'
import { makeSummaryGateway, taskFile } from './gateway.test-helpers'

beforeEach(() => {
  hideToast()
})

describe('cardMenuItems — пункты меню «⋯» по статусу', () => {
  it('в работе: «Завершить» и «Архивировать»', () => {
    expect(cardMenuItems('active', 'ru').map(item => item.kind)).toEqual(['complete', 'archive'])
    expect(cardMenuItems('active', 'ru').map(item => item.label)).toEqual(['Завершить', 'Архивировать'])
    expect(cardMenuItems('active', 'en').map(item => item.label)).toEqual(['Complete', 'Archive'])
  })

  it('завершена: «Вернуть в работу» и «Архивировать»', () => {
    expect(cardMenuItems('completed', 'ru').map(item => item.kind)).toEqual(['reopen', 'archive'])
    expect(cardMenuItems('completed', 'en').map(item => item.label)).toEqual(['Reopen', 'Archive'])
  })

  it('в архиве: «Разархивировать»', () => {
    expect(cardMenuItems('archived', 'ru').map(item => item.kind)).toEqual(['unarchive'])
    expect(cardMenuItems('archived', 'en').map(item => item.label)).toEqual(['Unarchive'])
  })
})

describe('createCardTransitions — переходы статуса карточки', () => {
  it('все четыре перехода переписывают файл и показывают тост с «Отменить»', async () => {
    const { gateway } = await makeSummaryGateway({
      files: {
        'Задачи/Активная.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00001', title: 'Активная' }),
        'Задачи/Завершена.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00002', title: 'Завершена', status: 'completed' }),
        'Задачи/Вархиве.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00003', title: 'Вархиве', status: 'archived' }),
      },
    })
    const busy: string[] = []
    const flow = createCardTransitions({
      gateway,
      locale: () => 'ru',
      busy: (id, isBusy) => {
        if (isBusy)
          busy.push(id)
      },
    })

    expect(await flow.run('complete', '01ARZ3NDEKTSV4RRFFQ6G00001')).toBe(true)
    expect(useToast().toast.value?.message).toBe('Задача завершена')
    expect((await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00001')).status).toBe('completed')

    expect(await flow.run('reopen', '01ARZ3NDEKTSV4RRFFQ6G00001')).toBe(true)
    expect(useToast().toast.value?.message).toBe('Задача возвращена в работу')

    expect(await flow.run('archive', '01ARZ3NDEKTSV4RRFFQ6G00002')).toBe(true)
    expect((await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00002')).status).toBe('archived')

    expect(await flow.run('unarchive', '01ARZ3NDEKTSV4RRFFQ6G00003')).toBe(true)
    expect((await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00003')).status).toBe('active')
    expect(busy.length).toBeGreaterThanOrEqual(4)
  })

  it('«Отменить» в тосте выполняет обратный переход той же задачи', async () => {
    const { gateway } = await makeSummaryGateway({
      files: { 'Задачи/Задача.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00001', title: 'Задача' }) },
    })
    const flow = createCardTransitions({ gateway, locale: () => 'ru', busy: () => {} })

    await flow.run('complete', '01ARZ3NDEKTSV4RRFFQ6G00001')
    useToast().runAction()
    await new Promise<void>(resolve => setTimeout(resolve, 0))

    expect((await gateway.getTask('01ARZ3NDEKTSV4RRFFQ6G00001')).status).toBe('active')
  })

  it('неверный переход — ConflictError текстом в тосте', async () => {
    const { gateway } = await makeSummaryGateway({
      files: { 'Задачи/Завершена.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00001', title: 'Завершена', status: 'completed' }) },
    })
    const flow = createCardTransitions({ gateway, locale: () => 'ru', busy: () => {} })

    expect(await flow.run('complete', '01ARZ3NDEKTSV4RRFFQ6G00001')).toBe(false)
    expect(useToast().toast.value?.message).toContain('только задачу в работе')
  })

  it('чужой id — NotFoundError, нарушенный файл — BrokenTaskError; записи нет', async () => {
    const brokenText = taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00002', title: 'Сломан' }).replace('status: active\n', '')
    const { gateway } = await makeSummaryGateway({
      files: { 'Задачи/Сломан.md': brokenText },
    })
    const flow = createCardTransitions({ gateway, locale: () => 'ru', busy: () => {} })

    expect(await flow.run('complete', '01JUNKNOWN000000000000000009')).toBe(false)
    expect(useToast().toast.value?.message).toBe('Не удалось изменить статус')

    expect(await flow.run('complete', '01ARZ3NDEKTSV4RRFFQ6G00002')).toBe(false)
    expect(useToast().toast.value?.message).toContain('Отсутствует обязательное свойство')
    expect(gateway.listBrokenTasks()).toHaveLength(1)
  })
})
