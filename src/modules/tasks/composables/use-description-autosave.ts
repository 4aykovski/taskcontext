import type { Ref } from 'vue'
import type { Locale, Step } from '@/model'
import type { TimerClock } from '@/shared/lib/clock'
import { readonly, ref } from 'vue'
import { realTimerClock } from '@/shared/lib/clock'
import { createDebounce } from '@/shared/lib/debounce'
import { showToast } from '@/shared/ui/toast'
import { errorText, hasConflictCode, OPERATION_FAILED_MESSAGE } from './task-errors'

/**
 * Отложенная отправка описания шага (решения оркестратора §2 п.3): правка
 * переписывает колонку шагов целиком, поэтому запрос уходит через 800 мс
 * после последнего нажатия, а не на каждое. Flush — незамедлительная
 * отправка при уходе фокуса из поля, сворачивании шевроном и уходе с
 * маршрута. Один запрос за раз: flush во время запроса в полёте дубликат
 * не шлёт — свежий текст уходит следом, а поздний ответ старой правки не
 * перебивает новее набранный в локальном документе. Часы инжектируются
 * (AGENTS.md): приложение использует настоящие, тесты — фейковые.
 */

/** Пауза после последнего нажатия, через которую уходит сохранение. */
export const DESCRIPTION_SAVE_DELAY_MS = 800

/** Сколько миллисекунд после успешной отправки виден индикатор «Сохранено». */
export const SAVED_INDICATOR_MS = 1600

export interface DescriptionAutosave {
  /**
   * Запоминает текст правки и переносит отправку на 800 мс после последнего
   * вызова.
   */
  schedule: (text: string) => void

  /**
   * Отправляет запомненный текст сразу; несохранённой правки нет — ничего
   * не делает. Сетевая неудача оставляет правку несохранённой: текст
   * остаётся в поле, повтор уйдёт со следующим flush.
   */
  flush: () => Promise<void>

  /** Виден ли индикатор «Сохранено» после успешной отправки. */
  readonly savedVisible: Ref<boolean>

  /** Снимает таймеры отправки и индикатора. */
  dispose: () => void
}

export interface DescriptionAutosaveOptions {
  /** Задача, чьей правке принадлежит сохранение: ключ реестра смывания. */
  taskId: string

  /** Сохранение текста: шлюз `updateStep` с телом описания. */
  save: (text: string) => Promise<Step>

  /** Успешная отправка: наверх уходит сохранённый шаг. */
  onSaved?: (step: Step) => void

  /** Конфликт — документ меняли в другом месте: перечитывается молча, правка снимается. */
  onConflict?: () => void

  /** Язык текстов ошибок — язык Obsidian на момент открытия страницы. */
  locale?: Locale

  /** Часы планирования; по умолчанию настоящие. */
  clock?: TimerClock
}

// Реестр несохранённых правок по задачам (решения оркестратора §2 п.3):
// перед `advance` и `undo-advance` той же задачи машина черновика смывает
// правки — откат хода не должен разминуться с ещё не отправленным
// описанием. Экземпляр автосохранения регистрируется при создании и
// уходит из реестра в `dispose`.
const pendingSaves = new Map<string, Set<() => Promise<void>>>()

/**
 * Смывает несохранённые правки описаний одной задачи: возвращает промис,
 * который разрешается, когда все правки задачи отправлены (или когда их
 * нет — сразу). Неудачная отправка не rejection: автосохранение само
 * объясняет сеть тостом и оставляет текст несохранённым.
 */
export function flushTaskSaves(taskId: string): Promise<void> {
  const flushes = pendingSaves.get(taskId)

  if (flushes === undefined || flushes.size === 0)
    return Promise.resolve()

  return Promise.all([...flushes].map(flush => flush())).then(() => undefined)
}

export function createDescriptionAutosave(options: DescriptionAutosaveOptions): DescriptionAutosave {
  const clock = options.clock ?? realTimerClock

  const debouncer = createDebounce(DESCRIPTION_SAVE_DELAY_MS, clock)

  // Модульный реестр правок: экземпляр отдаёт свой flush под ключом задачи,
  // машина черновика смывает его перед advance/undo-advance той же задачи.
  const flushes = pendingSaves.get(options.taskId) ?? new Set<() => Promise<void>>()

  pendingSaves.set(options.taskId, flushes)

  // В реестр едет сама функция смывания: identity нужна, чтобы снять
  // экземпляр с учёта в `dispose`.
  flushes.add(flush)

  const savedVisible = ref(false)

  let savedTimer: unknown = null

  // Несохранённая правка: null — всё отправлено, строка — текст, который
  // ещё ждёт сохранения (или повторной попытки после сетевой неудачи).
  let pendingText: string | null = null

  // Запрос в полёте: разрешается после того, как ответ применён (или
  // неудача объяснена). Один запрос за раз: следующий уходит, только
  // когда ответ этого пришёл — дубликата PATCH и перестановки ответов
  // местами не бывает.
  let inFlight: Promise<void> | null = null

  // После dispose очередь не отправляется: запрос в полёте доезжает сам,
  // несохранённый текст остаётся несохранённым.
  let disposed = false

  function showSaved(): void {
    if (savedTimer !== null)
      clock.clearTimeout(savedTimer)

    savedVisible.value = true

    savedTimer = clock.setTimeout(() => {
      savedVisible.value = false
      savedTimer = null
    }, SAVED_INDICATOR_MS)
  }

  /**
   * Отправляет текст и обрабатывает ответ. Пока правка в полёте, набранный
   * поверх текст остаётся в `pendingText`; ответ этой правки применяется,
   * только если новее набранного нет — поздний ответ старой правки не
   * перебивает текст в локальном документе. Возврат — полёт: промис,
   * разрешающийся после ответа, когда флаг полёта уже погашен.
   */
  function send(text: string): Promise<void> {
    const settled = (async () => {
      try {
        const step = await options.save(text)

        // Во время запроса могли прийти новые нажатия: стираем только свою
        // правку, новая ждёт своей отправки.
        if (pendingText === text)
          pendingText = null

        // Новее набранный текст ждёт отправки: ответ этой правки мимо —
        // документ получит свежий текст следующим запросом.
        if (pendingText === null) {
          options.onSaved?.(step)

          showSaved()
        }
      }
      catch (cause) {
        if (hasConflictCode(cause, 'step_already_completed')) {
          // Решения оркестратора §2 п.7: на updateTaskStep конфликт
          // перечитывает документ молча — перечитанный документ снимает
          // локальную правку сам.
          if (pendingText === text)
            pendingText = null

          options.onConflict?.()

          return
        }

        // Сеть недоступна (решения §2 п.8): тост с причиной, текст не
        // теряется — правка остаётся несохранённой до следующего flush.
        showToast(errorText(cause, OPERATION_FAILED_MESSAGE, options.locale ?? 'ru'))
      }
    })()

    // Флаг полёта гаснет раньше, чем подписчики полёта продолжатся.
    const flight = settled.then(() => {
      inFlight = null
    })

    inFlight = flight

    return flight
  }

  /**
   * Отправляет несохранённый текст, когда полёт свободен; занят — дожидаясь
   * его, и уходит свежий текст из очереди, а не дубль отправленного.
   * Тот же текст после сетевой неудачи сам не повторяется: правка ждёт
   * следующего flush. Разрешается, когда попыток больше не осталось.
   * `force` — явный flush: очередь доезжает и после `dispose` (уход с
   * маршрута смывает последние нажатия, а не теряет их).
   */
  function sendPending(force = false): Promise<void> {
    if (inFlight !== null)
      return inFlight.then(() => sendPending(force))

    if (pendingText === null || (disposed && !force))
      return Promise.resolve()

    const text = pendingText

    const flight = send(text)

    return flight.then(() => {
      // Во время запроса набрали новый текст — он уходит следом; тот же
      // текст после неудачи повтор не получает.
      if (pendingText !== null && pendingText !== text)
        return sendPending(force)

      return Promise.resolve()
    })
  }

  /**
   * Отправляет запомненный текст сразу; несохранённой правки нет — ничего
   * не делает. Flush во время запроса в полёте дубликат не шлёт: свежий
   * текст уходит после ответа. Сетевая неудача оставляет правку
   * несохранённой: текст остаётся в поле, повтор уйдёт со следующим flush.
   * Явный flush доезжает и после `dispose`: уход с маршрута смывает
   * последние нажатия, даже если они пришли поверх запроса в полёте.
   */
  async function flush(): Promise<void> {
    debouncer.cancel()

    await sendPending(true)
  }

  return {
    schedule(text: string): void {
      pendingText = text

      debouncer.run(() => void sendPending())
    },

    flush,

    savedVisible: readonly(savedVisible),

    dispose(): void {
      debouncer.cancel()

      disposed = true

      flushes.delete(flush)

      if (flushes.size === 0)
        pendingSaves.delete(options.taskId)

      if (savedTimer !== null) {
        clock.clearTimeout(savedTimer)

        savedTimer = null
      }
    },
  }
}
