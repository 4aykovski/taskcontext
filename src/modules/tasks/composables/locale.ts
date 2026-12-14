import type { Locale } from '@/model'
import { moment } from 'obsidian'

/**
 * Язык интерфейса — язык Obsidian (ADR 0008): тексты ошибок модели
 * двуязычные, строку для показа выбирает `resolveText` с этим языком.
 * `moment.locale()` отдаёт активную локаль приложения; отличные от русского
 * коды показывают английские тексты — второй язык модели.
 */
export function interfaceLocale(): Locale {
  return moment.locale() === 'ru' ? 'ru' : 'en'
}
