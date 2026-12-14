/**
 * Лимиты полей задачи (дизайн §7.1): те же правила проверяет сервер,
 * `maxlength` полей лишь держит ввод пользователя до отправки.
 */

/** Название: 1–200 символов. */
export const TITLE_MAX_LENGTH = 200

/** Фокус (цель): до 2000 символов. */
export const FOCUS_MAX_LENGTH = 2000

/** Категория: до 60 символов. */
export const CATEGORY_MAX_LENGTH = 60

/** Один тег: до 40 символов — тот же `maxlength` поля ввода тега. */
export const TAG_MAX_LENGTH = 40

/** Больше тегов у задачи не бывает (дизайн §7.1). */
export const MAX_TAGS = 20
