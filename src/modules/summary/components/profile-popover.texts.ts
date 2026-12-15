import type { BilingualText } from '@/model'

/** Тексты профиля сводки (§2.3) на двух языках (ADR 0008); подписи статусов — в `statuses.ts`. */
export const TEXTS = {
  /** Подпись кнопки профиля для скринридера. */
  profileAria: { ru: 'Профиль', en: 'Profile' },
  /** Заголовок блока назначений клавиш. */
  hotkeys: { ru: 'Горячие клавиши', en: 'Hotkeys' },
  /** Клавиша без назначения в настройках Obsidian. */
  unassigned: { ru: 'Не назначено', en: 'Not assigned' },
} satisfies Record<string, BilingualText>
