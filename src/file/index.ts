/**
 * Чтение и запись файла задачи (ADR 0009) — чистые функции над строкой, без
 * Obsidian API и без часов: `parseTaskFile` читает файл в документ модели
 * (`@/model`) или в результат `broken` с перечнем проблем; `serializeTaskFile`
 * пишет документ обратно, переписывая только ключи свойств и разделы
 * плагина. Чужие ключи, ключи связей (ADR 0010), чужие разделы, свободный
 * текст и концы строк сохраняются; разделы плагина идут в фиксированном
 * порядке. Шлюз vault (#7) строится на этих двух функциях.
 *
 * Времена. Документ хранит строку ISO 8601 UTC ровно в том виде, в каком
 * она прочитана из файла, — пример ADR 0009 сам смешивает формы
 * (`created: 2026-12-08T10:12:00Z`, но `s:2026-12-08T10:12Z`), поэтому
 * незаменённое значение возвращается в файл тем же текстом. Валидны все
 * формы ISO 8601 UTC (`isValidTimestamp`): с секундами и без, с долями
 * секунды, со смещением `±HH:MM`. Новое время, которого в файле ещё не
 * было, плагин пишет в форме `formatTimestamp` — ISO 8601 UTC с точностью
 * до секунды (`2026-12-14T09:41:00Z`); той же формы держатся часы шлюза.
 */

export { MARKER_KEY, MARKER_VALUE, RELATION_KEYS } from './frontmatter'
export type { RelationFileKey } from './frontmatter'
export { isTaskId, parseTaskFile, SECTION_NAMES } from './parse'
export type { FileProblem, FileProblemPlace, ParsedTaskFile, SectionName } from './parse'
export type { FileRelationEntry, FileRelations, Wikilink } from './relations'
export { parseWikilink, readFileRelations, wikilinkFor, writeRelationKey } from './relations'
export { serializeTaskFile } from './serialize'
export { DUPLICATE_ID_TEXT, FILE_PROBLEM_TEXTS } from './texts'
export type { FileProblemKey } from './texts'
export { formatTimestamp, isValidTimestamp } from './timestamps'
