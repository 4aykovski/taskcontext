import type { BilingualText, Locale, TaskStatus } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { resolveText } from '@/model'
import { errorText } from '@/modules/tasks/composables/task-errors'
import { BrokenTaskError } from '@/shared/data'
import { showToast } from '@/shared/ui/toast'

/**
 * Переходы статуса карточки сводки (меню «⋯», дизайн §3.3): метод шлюза,
 * тост с «Отменить». Одна таблица — единственный источник имён переходов и
 * пар «переход ↔ отмена»; меню карточки строит пункты по статусу из неё же.
 * Тексты — на двух языках (ADR 0008), строку выбирает `resolveText` с языком
 * показа; таблицы экспортированы ради теста-обхода реестров.
 */
export const TRANSITIONS = {
  complete: { perform: 'completeTask', toast: { ru: 'Задача завершена', en: 'Task completed' }, undo: 'reopen' },
  reopen: { perform: 'reopenTask', toast: { ru: 'Задача возвращена в работу', en: 'Task reopened' }, undo: 'complete' },
  archive: { perform: 'archiveTask', toast: { ru: 'Задача в архиве', en: 'Task archived' }, undo: 'unarchive' },
  unarchive: { perform: 'unarchiveTask', toast: { ru: 'Задача возвращена из архива', en: 'Task unarchived' }, undo: 'archive' },
} as const

export type TransitionKind = keyof typeof TRANSITIONS

/** Подписи пунктов меню «⋯» на двух языках. */
export const MENU_TEXTS = {
  complete: { ru: 'Завершить', en: 'Complete' },
  reopen: { ru: 'Вернуть в работу', en: 'Reopen' },
  archive: { ru: 'Архивировать', en: 'Archive' },
  unarchive: { ru: 'Разархивировать', en: 'Unarchive' },
} satisfies Record<TransitionKind, BilingualText>

/** Кнопка «Отменить» в тосте перехода. */
export const UNDO_TEXTS: BilingualText = { ru: 'Отменить', en: 'Undo' }

/** Запасной текст ошибки перехода, которую причина не объяснила. */
export const FAILED_TEXTS: BilingualText = { ru: 'Не удалось изменить статус', en: 'Failed to change the status' }

/** Пункты меню «⋯» по статусу карточки (тикет #14): подписи на языке показа и виды переходов. */
export function cardMenuItems(status: TaskStatus, locale: Locale): Array<{ kind: TransitionKind, label: string }> {
  if (status === 'active') {
    return [
      { kind: 'complete', label: resolveText(MENU_TEXTS.complete, locale) },
      { kind: 'archive', label: resolveText(MENU_TEXTS.archive, locale) },
    ]
  }

  if (status === 'completed') {
    return [
      { kind: 'reopen', label: resolveText(MENU_TEXTS.reopen, locale) },
      { kind: 'archive', label: resolveText(MENU_TEXTS.archive, locale) },
    ]
  }

  return [{ kind: 'unarchive', label: resolveText(MENU_TEXTS.unarchive, locale) }]
}

/** Что меню карточки зовёт: шлюз, язык текстов ошибок и блокировка карточки. */
export interface CardTransitionsHost {
  gateway: Pick<TaskGateway, 'completeTask' | 'reopenTask' | 'archiveTask' | 'unarchiveTask'>
  /** Язык текстов ошибок — язык Obsidian на момент показа сводки. */
  locale: () => Locale
  /** Карточка в полёте перехода: `aria-busy` по id на время вызова. */
  busy: (id: string, busy: boolean) => void
}

export interface CardTransitionsFlow {
  /** Выполняет переход `kind` для задачи `id`; `false` — переход не удался. */
  run: (kind: TransitionKind, id: string) => Promise<boolean>
}

/**
 * Поток переходов статуса карточки сводки. «Отменить» в тосте выполняет
 * обратный переход той же задачи; на время вызова карточка `aria-busy`,
 * повторный запуск игнорируется. Ошибки типизированы и показываются
 * тостом: конфликт («статус уже сменился»), нарушенный файл, не найдена.
 */
export function createCardTransitions(host: CardTransitionsHost): CardTransitionsFlow {
  let inFlight = false

  async function run(kind: TransitionKind, id: string): Promise<boolean> {
    const transition = TRANSITIONS[kind]

    if (inFlight)
      return false

    inFlight = true
    host.busy(id, true)
    try {
      await host.gateway[transition.perform](id)
      const locale = host.locale()
      showToast(resolveText(transition.toast, locale), {
        label: resolveText(UNDO_TEXTS, locale),
        action: () => void run(transition.undo, id),
      })
      return true
    }
    catch (cause) {
      // Неудавшийся переход: чужая или несуществующая задача, нарушенный
      // файл (перечень проблем — первой строкой), конфликт (статус сменился
      // в другом месте).
      showToast(cause instanceof BrokenTaskError && cause.problems.length > 0
        ? resolveText(cause.problems[0]!.text, host.locale())
        : errorText(cause, resolveText(FAILED_TEXTS, host.locale()), host.locale()))
      return false
    }
    finally {
      inFlight = false
      host.busy(id, false)
    }
  }

  return { run }
}
