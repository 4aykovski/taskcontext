/**
 * Подсказки полей формы: существующие значения (категории, теги) без
 * повторов, подходящие под набранный текст. Пустой ввод показывает все —
 * так подсказки видны сразу при фокусе на поле.
 */
export function filterSuggestions(query: string, suggestions: readonly string[]): string[] {
  const unique = [...new Set(suggestions.map(value => value.trim()).filter(Boolean))]
  const needle = query.trim().toLocaleLowerCase('ru')

  if (!needle)
    return unique

  return unique.filter(value => value.toLocaleLowerCase('ru').includes(needle))
}
