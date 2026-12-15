import type { BilingualText } from './texts'
import { describe, expect, it } from 'bun:test'
import {
  categoryRule,
  deadlineRule,
  focusRule,
  LIMITS,
  linkTitleRule,
  linkURLRule,
  noteTextRule,
  planItemTextRule,
  questionTextRule,
  relationExplanationRule,
  stepDescriptionRule,
  stepTitleRule,
  tagProblem,
  titleRule,
} from './rules'
import { FIELD_RULE_TEXTS } from './texts'

/** Кириллическая строка заданной длины в символах. */
const ru = (n: number): string => 'я'.repeat(n)

/** Сверка правила с текстом конкретного ключа из таблицы текстов. */
function expectRuleKey(actual: BilingualText | null, key: string): void {
  expect(actual).toEqual(FIELD_RULE_TEXTS[key as keyof typeof FIELD_RULE_TEXTS])
}

describe('titleRule — название 1–200', () => {
  it('пустое и из одних пробелов — нарушение обязательности', () => {
    expectRuleKey(titleRule(''), 'title_required')
    expectRuleKey(titleRule('   '), 'title_required')
  })

  it('один символ валиден, включая кириллицу', () => {
    expect(titleRule('я')).toBeNull()
    expect(titleRule('Ж')).toBeNull()
  })

  it('граница 200 символов валидна: кириллица считается по символам', () => {
    expect(titleRule(ru(LIMITS.title))).toBeNull()
  })

  it('201 символ — нарушение лимита', () => {
    expectRuleKey(titleRule(ru(LIMITS.title + 1)), 'title_max')
  })

  it('эмодзи считается одним символом, как руны в Go', () => {
    const emoji = '😀'.repeat(LIMITS.title)
    expect(titleRule(emoji)).toBeNull()
    expectRuleKey(titleRule(`${emoji}😀`), 'title_max')
  })

  it('пробелы по краям срезаются: 200 символов с пробелами вокруг валидны', () => {
    expect(titleRule(`  ${ru(LIMITS.title)}  `)).toBeNull()
  })

  it('201 символ после обрезки — нарушение лимита', () => {
    expectRuleKey(titleRule(` ${ru(LIMITS.title + 1)} `), 'title_max')
  })

  it('из одних пробелов нарушение обязательности важнее длины', () => {
    expectRuleKey(titleRule(' '.repeat(LIMITS.title + 1)), 'title_required')
  })

  it('решётка, скобки, циркумфлекс и вертикальная черта отклоняются: название — имя файла и цель связей', () => {
    for (const bad of ['C# рефакторинг', 'План [черновик]', 'Список] задач', 'Сдвиг ^2', 'Что? | Почему?', '[[вики]]']) {
      expectRuleKey(titleRule(bad), 'title_characters')
    }
  })

  it('лимит важнее запрещённых символов: 201 символ с решёткой — нарушение лимита', () => {
    expectRuleKey(titleRule(`#${'я'.repeat(LIMITS.title)}`), 'title_max')
  })

  it('название без запрещённых символов валидно', () => {
    expect(titleRule('C плюс плюс — рефакторинг')).toBeNull()
  })
})

describe('focusRule — фокус до 2000', () => {
  it('пустой фокус валиден', () => {
    expect(focusRule('')).toBeNull()
  })

  it('один символ валиден, границы 2000 и 2001', () => {
    expect(focusRule('я')).toBeNull()
    expect(focusRule(ru(LIMITS.focus))).toBeNull()
    expectRuleKey(focusRule(ru(LIMITS.focus + 1)), 'focus_max')
  })
})

describe('categoryRule — категория до 60', () => {
  it('один символ валиден, границы 60 и 61', () => {
    expect(categoryRule('я')).toBeNull()
    expect(categoryRule(ru(LIMITS.category))).toBeNull()
    expectRuleKey(categoryRule(ru(LIMITS.category + 1)), 'category_max')
  })
})

describe('deadlineRule — календарная дата YYYY-MM-DD', () => {
  it('пустая строка — «дедлайна нет», валидна', () => {
    expect(deadlineRule('')).toBeNull()
  })

  it('валидные календарные даты', () => {
    expect(deadlineRule('2026-12-31')).toBeNull()
    expect(deadlineRule('2028-02-29')).toBeNull()
  })

  it('не календарные значения — нарушение формата', () => {
    for (const bad of ['2027-02-29', '2026-13-01', '2026-00-10', '2026-12-32', '2026-1-2', '2026-12', '2026-12-31T10:00', 'нет']) {
      expectRuleKey(deadlineRule(bad), 'deadline_format')
    }
  })
})

describe('tagProblem — теги Obsidian: до 20 уникальных по 40', () => {
  it('пустой список валиден', () => {
    expect(tagProblem([])).toBeNull()
  })

  it('границы 20 и 21 тега', () => {
    expect(tagProblem(Array.from({ length: LIMITS.tags }, (_, i) => `т${i}`))).toBeNull()
    expectRuleKey(tagProblem(Array.from({ length: LIMITS.tags + 1 }, (_, i) => `т${i}`)), 'tags_max')
  })

  it('пустой тег — нарушение', () => {
    expectRuleKey(tagProblem(['ui', '  ']), 'tag_required')
  })

  it('границы 40 и 41 символа тега', () => {
    expect(tagProblem([ru(LIMITS.tag)])).toBeNull()
    expectRuleKey(tagProblem([ru(LIMITS.tag + 1)]), 'tag_max')
  })

  it('пробелы внутри тега запрещены', () => {
    expectRuleKey(tagProblem(['ui ux']), 'tag_characters')
    expectRuleKey(tagProblem([' ui']), 'tag_characters')
  })

  it('цифровой тег без букв — нарушение', () => {
    expectRuleKey(tagProblem(['2026']), 'tag_letter')
  })

  it('повтор тега без учёта регистра — нарушение', () => {
    expectRuleKey(tagProblem(['ui', 'UI']), 'tags_unique')
  })

  it('кириллический тег и вложенность через слэш валидны', () => {
    expect(tagProblem(['срочно', 'проект/подготовка', 'y2026', 'ui_ux-хорошо'])).toBeNull()
  })

  it('эмодзи и общепринятые символы Obsidian валидны', () => {
    expect(tagProblem(['важно!', '🔥срочно'])).toBeNull()
  })

  it('управляющий символ — вне набора Obsidian', () => {
    expectRuleKey(tagProblem(['ui\u0007ux']), 'tag_characters')
  })

  it('порядок нарушений: лимит длины раньше набора символов', () => {
    expectRuleKey(tagProblem([`${ru(LIMITS.tag)} ;`]), 'tag_max')
  })
})

describe('stepTitleRule — шаг 1–300', () => {
  it('пустое и из одних пробелов — нарушение обязательности', () => {
    expectRuleKey(stepTitleRule(''), 'step_title_required')
    expectRuleKey(stepTitleRule(' \t '), 'step_title_required')
  })

  it('один символ валиден, границы 300 и 301', () => {
    expect(stepTitleRule('я')).toBeNull()
    expect(stepTitleRule(ru(LIMITS.stepTitle))).toBeNull()
    expectRuleKey(stepTitleRule(ru(LIMITS.stepTitle + 1)), 'step_title_max')
  })
})

describe('stepDescriptionRule — описание шага до 10 000', () => {
  it('пустое описание валидно', () => {
    expect(stepDescriptionRule('')).toBeNull()
  })

  it('один символ валиден, границы 10 000 и 10 001', () => {
    expect(stepDescriptionRule('я')).toBeNull()
    expect(stepDescriptionRule(ru(LIMITS.stepDescription))).toBeNull()
    expectRuleKey(stepDescriptionRule(ru(LIMITS.stepDescription + 1)), 'step_description_max')
  })
})

describe('noteTextRule — заметка 1–5000', () => {
  it('пустая и из одних пробелов — нарушение обязательности', () => {
    expectRuleKey(noteTextRule(''), 'note_text_required')
    expectRuleKey(noteTextRule('   '), 'note_text_required')
  })

  it('один символ валиден, границы 5000 и 5001', () => {
    expect(noteTextRule('я')).toBeNull()
    expect(noteTextRule(ru(LIMITS.note))).toBeNull()
    expectRuleKey(noteTextRule(ru(LIMITS.note + 1)), 'note_text_max')
  })
})

describe('questionTextRule — вопрос 1–500', () => {
  it('пустой и из одних пробелов — нарушение обязательности', () => {
    expectRuleKey(questionTextRule(''), 'question_text_required')
    expectRuleKey(questionTextRule('   '), 'question_text_required')
  })

  it('один символ валиден, границы 500 и 501', () => {
    expect(questionTextRule('я')).toBeNull()
    expect(questionTextRule(ru(LIMITS.question))).toBeNull()
    expectRuleKey(questionTextRule(ru(LIMITS.question + 1)), 'question_text_max')
  })
})

describe('planItemTextRule — пункт плана 1–500', () => {
  it('пустой и из одних пробелов — нарушение обязательности', () => {
    expectRuleKey(planItemTextRule(''), 'plan_item_text_required')
    expectRuleKey(planItemTextRule('   '), 'plan_item_text_required')
  })

  it('один символ валиден, границы 500 и 501', () => {
    expect(planItemTextRule('я')).toBeNull()
    expect(planItemTextRule(ru(LIMITS.planItem))).toBeNull()
    expectRuleKey(planItemTextRule(ru(LIMITS.planItem + 1)), 'plan_item_text_max')
  })
})

describe('linkURLRule — адрес только http/https с host', () => {
  it('валидные адреса', () => {
    expect(linkURLRule('https://example.com')).toBeNull()
    expect(linkURLRule('http://example.com/path?query=1')).toBeNull()
    expect(linkURLRule('HTTP://EXAMPLE.COM')).toBeNull()
  })

  it('пустой, без схемы, с другой схемой и без host — нарушение', () => {
    for (const bad of ['', '   ', 'example.com', 'ftp://example.com', 'http://', 'https:///path', 'http:/example.com']) {
      expectRuleKey(linkURLRule(bad), 'link_url')
    }
  })
})

describe('linkTitleRule — название ссылки до 200', () => {
  it('пустое название валидно — домен подставит сервис (#6)', () => {
    expect(linkTitleRule('')).toBeNull()
  })

  it('один символ валиден, границы 200 и 201', () => {
    expect(linkTitleRule('я')).toBeNull()
    expect(linkTitleRule(ru(LIMITS.linkTitle))).toBeNull()
    expectRuleKey(linkTitleRule(ru(LIMITS.linkTitle + 1)), 'link_title_max')
  })
})

describe('relationExplanationRule — пояснение связи до 200', () => {
  it('пустое пояснение валидно', () => {
    expect(relationExplanationRule('')).toBeNull()
  })

  it('один символ валиден, границы 200 и 201', () => {
    expect(relationExplanationRule('я')).toBeNull()
    expect(relationExplanationRule(ru(LIMITS.relationExplanation))).toBeNull()
    expectRuleKey(relationExplanationRule(ru(LIMITS.relationExplanation + 1)), 'relation_explanation_max')
  })

  it('скобки рвут разбор ссылки `[[…|пояснение]]` — нарушение символов (ADR 0010)', () => {
    expectRuleKey(relationExplanationRule(']'), 'relation_explanation_characters')
    expectRuleKey(relationExplanationRule('['), 'relation_explanation_characters')
    expectRuleKey(relationExplanationRule('см. [1]'), 'relation_explanation_characters')
    expectRuleKey(relationExplanationRule('[[внутри]]'), 'relation_explanation_characters')
  })

  it('переводы строк рвут потоковый список свойств — нарушение символов (ADR 0010)', () => {
    expectRuleKey(relationExplanationRule('строка\nвторая'), 'relation_explanation_characters')
    expectRuleKey(relationExplanationRule('возврат\rкаретки'), 'relation_explanation_characters')
    expectRuleKey(relationExplanationRule('конец\r\nстроки'), 'relation_explanation_characters')
  })
})
