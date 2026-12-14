import type { Rule } from 'lightningcss'
import { transform } from 'lightningcss'
import { ROOT_CLASS } from '../root.js'

/**
 * Доводит CSS плагина до изоляции в корневом контейнере (D3): правило
 * вне области корня недопустимо. Функция чистая: CSS на входе — CSS на
 * выходе, два прохода.
 *
 * 1. lightningcss: выбрасывает слой `@layer properties` (инициализация
 *    `--tw-*` для браузеров без поддержки `@property`; в Obsidian
 *    современный Chromium — ADR 0008 — слой мёртвый) и минифицирует.
 * 2. Правила с селекторами только из `:root` и `:host` (хвост Tailwind,
 *    если переменная темы всё же окажется используемой) переезжают на
 *    корневой контейнер; токены контейнера объявлены раньше и в слое,
 *    поэтому при коллизии выигрывают они.
 *
 * Второй проход текстовый, а не через visitor lightningcss: в версии
 * 1.33 правило, возвращённое из visitor, с `var()` в объявлениях не
 * проходит обратную десериализацию («expected an object-like struct
 * named Specifier, found ()») — сборка падает вместо переписывания.
 * В отличие от слепой замены подстрок спайка #3 здесь учитывается
 * структура: содержимое `@scope` не трогается, а `:root` среди других
 * селекторов не переписывается.
 */
export function scopeStylesCss(css: string): string {
  const { code } = transform({
    filename: 'styles.css',
    code: new TextEncoder().encode(css),
    minify: true,
    visitor: {
      Rule(rule: Rule) {
        // Инициализация `--tw-*` для браузеров без поддержки @property.
        if (rule.type === 'layer-block' && rule.value.name?.join(' ') === 'properties')
          return []
      },
    },
  })
  return rewriteRootHostSelectors(new TextDecoder().decode(code))
}

/** Список селекторов переписывается, если каждый из них — ровно `:root` или `:host`. */
function isRootHostSelectorList(selectorList: string): boolean {
  const selectors = selectorList.split(',')
  return selectors.length > 0
    && selectors.every((selector) => {
      const trimmed = selector.trim()
      return trimmed === ':root' || trimmed === ':host'
    })
}

/**
 * Переписывает селекторы `:root`/`:host` на корневой контейнер в
 * минифицированном CSS. Правило — это `прелюдия{…}`; прелюдией может
 * быть и at-правило (`@media …`, `@keyframes spin`), поэтому
 * переписывается только список из чистых `:root`/`:host`. Строки
 * пропускаются при подсчёте скобок; всё внутри `@scope` остаётся
 * нетронутым. Комментарии копятся отдельно от прелюдии и выводятся перед
 * ней: баннер сборки (лицензионный комментарий Tailwind) перед первым
 * правилом иначе превращал `:root,:host` в «не чистый» список, и то
 * правило оставалось на `:root` — вне корневого контейнера.
 */
function rewriteRootHostSelectors(css: string): string {
  let out = ''
  // Текст после последней границы (`;`, `{`, `}`) — прелюдия следующего
  // правила или at-правила.
  let prelude = ''
  // Комментарий после последней границы: выводится перед прелюдией.
  let comment = ''
  // Число открытых скобок незакрытого `@scope`: его тело не трогается.
  let scopeDepth = 0
  let quote = ''
  let inComment = false

  for (let i = 0; i < css.length; i++) {
    const char = css[i]!
    const next = css[i + 1]

    if (inComment) {
      comment += char
      if (char === '*' && next === '/') {
        comment += next
        i++
        inComment = false
      }
      continue
    }
    if (quote !== '') {
      prelude += char
      if (char === '\\') {
        // Экранированный символ строки значимости не имеет.
        if (next !== undefined) {
          prelude += next
          i++
        }
        continue
      }
      if (char === quote)
        quote = ''
      continue
    }
    if (char === '/' && next === '*') {
      comment += char + next!
      i++
      inComment = true
      continue
    }
    if (char === '\'' || char === '"') {
      quote = char
      prelude += char
      continue
    }

    if (char === '{') {
      out += comment
      comment = ''
      if (scopeDepth > 0) {
        scopeDepth++
        out += prelude
      }
      else if (/^@scope[\s(]/i.test(prelude.trimStart())) {
        scopeDepth = 1
        out += prelude
      }
      else if (isRootHostSelectorList(prelude)) {
        out += `.${ROOT_CLASS}`
      }
      else {
        out += prelude
      }
      out += char
      prelude = ''
      continue
    }
    if (char === '}' || char === ';') {
      if (char === '}' && scopeDepth > 0)
        scopeDepth--
      out += comment + prelude + char
      comment = ''
      prelude = ''
      continue
    }

    prelude += char
  }

  // Хвост без границы (обрезанный ввод) не теряется.
  return out + comment + prelude
}
