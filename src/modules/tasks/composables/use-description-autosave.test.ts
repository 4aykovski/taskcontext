import type { DescriptionAutosave } from './use-description-autosave'
import type { Step } from '@/model'
import type { FakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { ConflictError } from '@/model'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { flushMicrotasks } from '@/shared/lib/microtasks.test-helpers'
import { hideToast, setToastClock, useToast } from '@/shared/ui/toast/use-toast'
import { OPERATION_FAILED_MESSAGE } from './task-errors'
import { stepFixture } from './task-fixture'
import { createDescriptionAutosave, DESCRIPTION_SAVE_DELAY_MS, flushTaskSaves, SAVED_INDICATOR_MS } from './use-description-autosave'

/**
 * Автосохранение описания без DOM: отложенная отправка, flush, индикатор
 * «Сохранено», конфликт `409` и сетевая неудача — на фейковых часах.
 */

describe('createDescriptionAutosave', () => {
  let clock: FakeTimerClock

  let saves: string[][]

  let savedSteps: Step[]

  let conflicts: number

  const live: DescriptionAutosave[] = []

  beforeEach(() => {
    clock = fakeTimerClock()

    setToastClock(clock)

    hideToast()

    saves = []

    savedSteps = []

    conflicts = 0
  })

  function buildAutosave(fail?: (text: string) => unknown) {
    const autosave = createDescriptionAutosave({
      taskId: '01J2C3D4E5F6G7H8J9K0M1N2P3',
      locale: 'ru',
      save: async (text) => {
        saves.push([text])

        if (fail)
          await Promise.reject(fail(text))

        const step = stepFixture({ description: text })

        savedSteps.push(step)

        return step
      },
      onSaved: () => {},
      onConflict: () => {
        conflicts++
      },
      clock,
    })

    // Реестр смывания модульный и общий между файлами тестов: экземпляр
    // уходит из него в afterEach, чтобы не течь в соседние сценарии.
    live.push(autosave)

    return autosave
  }

  afterEach(() => {
    while (live.length > 0)
      live.pop()?.dispose()
  })

  it('отправляет правку через 800 мс после последнего нажатия', async () => {
    const autosave = buildAutosave()

    autosave.schedule('Черновик')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS - 1)
    await flushMicrotasks()

    expect(saves).toEqual([])

    clock.advance(1)
    await flushMicrotasks()

    expect(saves).toEqual([['Черновик']])
    expect(saves[0]?.[0]).toBe('Черновик')
  })

  it('переносит отправку на каждое новое нажатие — один запрос после паузы', async () => {
    const autosave = buildAutosave()

    autosave.schedule('Пер')

    clock.advance(500)
    await flushMicrotasks()

    autosave.schedule('Первый ра')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS - 100)
    await flushMicrotasks()

    expect(saves).toEqual([])

    clock.advance(100)
    await flushMicrotasks()

    expect(saves).toEqual([['Первый ра']])
  })

  it('flush отправляет правку сразу и снимает запланированный таймер', async () => {
    const autosave = buildAutosave()

    autosave.schedule('Черновик')

    clock.advance(100)
    await flushMicrotasks()

    await autosave.flush()
    await flushMicrotasks()

    expect(saves).toEqual([['Черновик']])

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    expect(saves).toEqual([['Черновик']])
  })

  it('flush без несохранённой правки ничего не отправляет', async () => {
    const autosave = buildAutosave()

    await autosave.flush()
    await flushMicrotasks()

    expect(saves).toEqual([])
  })

  it('показывает «Сохранено» на 1600 мс после успешной отправки', async () => {
    const autosave = buildAutosave()

    expect(autosave.savedVisible.value).toBe(false)

    autosave.schedule('Готово')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    expect(autosave.savedVisible.value).toBe(true)

    clock.advance(SAVED_INDICATOR_MS - 1)
    await flushMicrotasks()

    expect(autosave.savedVisible.value).toBe(true)

    clock.advance(1)
    await flushMicrotasks()

    expect(autosave.savedVisible.value).toBe(false)
  })

  it('конфликт 409 снимает правку и перечитывает документ молча', async () => {
    const autosave = buildAutosave(() => new ConflictError('step_already_completed'))

    autosave.schedule('Переписать')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    expect(conflicts).toBe(1)
    expect(useToast().toast.value).toBeNull()

    // Правка снята: следующий flush ничего не отправляет.
    await autosave.flush()
    await flushMicrotasks()

    expect(saves).toHaveLength(1)
  })

  it('сетевая неудача показывает тост и оставляет правку несохранённой', async () => {
    const autosave = buildAutosave(() => new Error('Load failed'))

    autosave.schedule('Черновик')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    expect(useToast().toast.value?.message).toBe(OPERATION_FAILED_MESSAGE.ru)

    // Текст не потерян: правка уходит повторным flush.
    await autosave.flush()
    await flushMicrotasks()

    expect(saves).toEqual([['Черновик'], ['Черновик']])
  })

  it('dispose снимает запланированную отправку и индикатор', async () => {
    const autosave = buildAutosave()

    autosave.schedule('Черновик')

    autosave.dispose()

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    expect(saves).toEqual([])
  })

  it('flush после dispose доезжает до ответа и отправляет свежий текст', async () => {
    const first = Promise.withResolvers<Step>()

    const autosave = createDescriptionAutosave({
      taskId: '01J2C3D4E5F6G7H8J9K0M1N2P3',
      locale: 'ru',
      save: (text) => {
        saves.push([text])

        return text === 'Первый' ? first.promise : Promise.resolve(stepFixture({ description: text }))
      },
      onSaved: () => {},
      clock,
    })

    live.push(autosave)

    autosave.schedule('Первый')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    // Запрос в полёте, поверх набрали новый текст — и уходим с маршрута:
    // StepDescription зовёт flush и сразу dispose.
    autosave.schedule('Второй')

    const flushing = autosave.flush()

    autosave.dispose()

    first.resolve(stepFixture({ description: 'Первый' }))

    await flushing
    await flushMicrotasks()

    // Последние нажатия не потеряны: свежий текст ушёл следом за ответом.
    expect(saves).toEqual([['Первый'], ['Второй']])
  })

  it('flush во время запроса в полёте не дублирует его — тот же текст уходит один раз', async () => {
    const hold = Promise.withResolvers<Step>()

    let calls = 0

    const autosave = createDescriptionAutosave({
      taskId: '01J2C3D4E5F6G7H8J9K0M1N2P3',
      locale: 'ru',
      save: (text) => {
        calls += 1

        saves.push([text])

        return calls === 1 ? hold.promise : Promise.resolve(stepFixture({ description: text }))
      },
      onSaved: () => {},
      clock,
    })

    live.push(autosave)

    autosave.schedule('Черновик')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    // Запрос ушёл и висит в полёте.
    expect(saves).toEqual([['Черновик']])

    // Уход из поля (flush) сразу после автосохранения: ответ ещё не пришёл.
    const flushing = autosave.flush()
    await flushMicrotasks()

    // Дубликата нет: полёт занят, тот же текст повторно не отправляется.
    expect(saves).toEqual([['Черновик']])

    hold.resolve(stepFixture({ description: 'Черновик' }))

    await flushing
    await flushMicrotasks()

    // Ответ закрыл правку: второй запрос не нужен вовсе.
    expect(saves).toEqual([['Черновик']])
    expect(calls).toBe(1)
  })

  it('flush во время запроса в полёте отправляет свежий текст следом, а старый ответ не перебивает его', async () => {
    const first = Promise.withResolvers<Step>()

    const second = Promise.withResolvers<Step>()

    const savedDescriptions: string[] = []

    const autosave = createDescriptionAutosave({
      taskId: '01J2C3D4E5F6G7H8J9K0M1N2P3',
      locale: 'ru',
      save: (text) => {
        saves.push([text])

        return text === 'Первый' ? first.promise : second.promise
      },
      onSaved: step => savedDescriptions.push(step.description),
      clock,
    })

    live.push(autosave)

    autosave.schedule('Первый')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    // Правка в полёте, поверх набрали новый текст и ушли из поля (flush).
    autosave.schedule('Второй')

    const flushing = autosave.flush()
    await flushMicrotasks()

    // Полёт занят: свежий текст ждёт ответа, дубликата нет.
    expect(saves).toEqual([['Первый']])

    // Ответ старой правки пришёл, пока в очереди новее набранный текст.
    first.resolve(stepFixture({ description: 'Первый' }))
    await flushMicrotasks()

    // Свежий текст ушёл следом — один запрос за раз.
    expect(saves).toEqual([['Первый'], ['Второй']])

    // Старый ответ применён не был: локальный документ не откатился к
    // старому тексту — он придёт с ответом свежего запроса.
    expect(savedDescriptions).toEqual([])

    second.resolve(stepFixture({ description: 'Второй' }))

    await flushing
    await flushMicrotasks()

    expect(savedDescriptions).toEqual(['Второй'])
    expect(autosave.savedVisible.value).toBe(true)
  })

  it('запрос в полёте, набранный поверх текст и его debounce: отправляется только свежий текст', async () => {
    const first = Promise.withResolvers<Step>()

    const autosave = createDescriptionAutosave({
      taskId: '01J2C3D4E5F6G7H8J9K0M1N2P3',
      locale: 'ru',
      save: (text) => {
        saves.push([text])

        return first.promise
      },
      onSaved: () => {},
      clock,
    })

    live.push(autosave)

    autosave.schedule('Первый')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    autosave.schedule('Второй')

    // Пауза после последнего нажатия истекла, пока первый запрос в полёте.
    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    // Второй запрос не начинается в полёте: один запрос за раз.
    expect(saves).toEqual([['Первый']])

    first.resolve(stepFixture({ description: 'Первый' }))
    await flushMicrotasks()

    // После ответа свежий текст уходит сам — очередь не теряется.
    expect(saves).toEqual([['Первый'], ['Второй']])
  })

  it('flush во время запроса в полёте доезжает до ответа: неудача полёта не рвёт очередь', async () => {
    const fail = Promise.withResolvers<unknown>()

    const autosave = createDescriptionAutosave({
      taskId: '01J2C3D4E5F6G7H8J9K0M1N2P3',
      locale: 'ru',
      save: (text) => {
        saves.push([text])

        return saves.length === 1 ? fail.promise as Promise<Step> : Promise.resolve(stepFixture({ description: text }))
      },
      onSaved: () => {},
      clock,
    })

    live.push(autosave)

    setToastClock(clock)

    autosave.schedule('Первый')

    clock.advance(DESCRIPTION_SAVE_DELAY_MS)
    await flushMicrotasks()

    autosave.schedule('Второй')

    const flushing = autosave.flush()

    // Первый запрос падает сетью, когда свежий текст уже в очереди.
    fail.reject(new Error('Load failed'))
    await flushMicrotasks()

    // Свежий текст получил свою попытку следом — очередь не потеряна.
    expect(saves).toEqual([['Первый'], ['Второй']])

    // Flush разрешился без rejection: неудачу объясняет тост, не промис.
    await expect(flushing).resolves.toBeUndefined()
    expect(useToast().toast.value?.message).toBe(OPERATION_FAILED_MESSAGE.ru)

    // Обе правки закрыты: следующий flush ничего не шлёт.
    await autosave.flush()
    await flushMicrotasks()

    expect(saves).toEqual([['Первый'], ['Второй']])
  })
})

describe('flushTaskSaves (реестр несохранённых правок по задачам)', () => {
  /** Ключ задачи, на котором проверяется реестр, — вне ключей других тестов. */
  const registryTask = '01J2C3D4E5F6G7H8J9K0M1N2P8'

  it('без несохранённых правок разрешается сразу', async () => {
    await expect(flushTaskSaves(registryTask)).resolves.toBeUndefined()
  })

  it('смывает правку задачи и ждёт её ответа', async () => {
    const clock = fakeTimerClock()

    const order: string[] = []

    const hold = Promise.withResolvers<Step>()

    const autosave = createDescriptionAutosave({
      taskId: registryTask,
      locale: 'ru',
      save: (text) => {
        order.push(`save:${text}`)

        return hold.promise
      },
      clock,
    })

    try {
      autosave.schedule('Черновик описания')

      const flushing = flushTaskSaves(registryTask)

      // Правка ушла на сервер, ответ ещё в полёте: смывание ждёт его.
      await flushMicrotasks()

      expect(order).toEqual(['save:Черновик описания'])

      hold.resolve(stepFixture({ description: 'Черновик описания' }))

      await expect(flushing).resolves.toBeUndefined()
    }
    finally {
      autosave.dispose()
    }
  })

  it('dispose снимает экземпляр с учёта: смывание больше ничего не ждёт', async () => {
    const clock = fakeTimerClock()

    const order: string[] = []

    const hold = Promise.withResolvers<Step>()

    const autosave = createDescriptionAutosave({
      taskId: registryTask,
      locale: 'ru',
      save: (text) => {
        order.push(`save:${text}`)

        return hold.promise
      },
      clock,
    })

    autosave.schedule('Черновик описания')

    autosave.dispose()

    // Правка не отправлялась, но и не числится: смывание разрешается сразу.
    await expect(flushTaskSaves(registryTask)).resolves.toBeUndefined()

    expect(order).toEqual([])
  })
})
