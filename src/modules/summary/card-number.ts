/**
 * Номера задач сводки (дизайн §3.5, §4) — единственное место правила «первые
 * десять, `0` — десятая»: карточка, память номеров и хоткей берут свои
 * значения отсюда.
 */

/** Сколько карточек сводки имеют номер хоткея: 1…9 и 0 — десятая. */
export const SUMMARY_NUMBER_COUNT = 10

/** Цифра хоткея по номеру задачи: у десятой — `0`, у остальных — сам номер. */
export function numberDigit(number: number): string {
  return number === SUMMARY_NUMBER_COUNT ? '0' : String(number)
}

/**
 * Номер хоткея на карточке сводки по индексу в списке (дизайн §4): у первых
 * десяти карточек — цифра хоткея Ctrl/⌘+цифра, у остальных номера нет — не
 * показывать хоткеи, которых нет.
 */
export function cardNumber(index: number): string | null {
  return index < SUMMARY_NUMBER_COUNT ? numberDigit(index + 1) : null
}
