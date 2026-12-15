// @ts-check
import antfu from '@antfu/eslint-config'

// Цвета живут только в токен-файле src/styles.css: в коде — токены и
// утилиты Tailwind, а не литералы. hex — только явные длины 3/4/6/8 (иначе
// регэксп матчит 5/7-значные префиксы), функции — по границе слова \b,
// чтобы, например, «myhsl(» не срабатывал.
const COLOR_LITERAL = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?|oklch)\(/

const COLOR_MESSAGE = 'Цветовой литерал: используйте токен или утилиту Tailwind вместо значения цвета.'

// Core-селекторы: JS-строки в TS и в секции <script> компонентов.
const colorRestrictions = [
  { selector: `Literal[value=${COLOR_LITERAL}]`, message: COLOR_MESSAGE },
  { selector: `TemplateElement[value.raw=${COLOR_LITERAL}]`, message: COLOR_MESSAGE },
]

export default antfu({
  type: 'app',
  vue: true,
  typescript: true,
  // prettier под капотом для css/html/markdown
  formatters: {
    css: true,
    html: true,
    markdown: 'prettier',
  },
  stylistic: {
    indent: 2,
    quotes: 'single',
    semi: false,
  },
  ignores: [
    'dist',
    'docs',
    // Фикстуры src/file — дословные файлы задач, форматировать их нельзя.
    'src/file/fixtures',
  ],
}, {
  files: ['**/*.d.ts'],
  rules: {
    'ts/no-empty-object-type': 'off',
  },
}, {
  files: ['**/*.ts'],
  rules: {
    'no-restricted-syntax': ['error', ...colorRestrictions],
  },
}, {
  // Статические атрибуты (<div class="...">) — это VLiteral, а выражения
  // биндингов (:class/:style) — узлы Literal/TemplateElement внутри
  // VExpressionContainer. Core no-restricted-syntax до шаблона не достёт,
  // поэтому здесь работает обёртка vue/no-restricted-syntax.
  files: ['**/*.vue'],
  rules: {
    'no-restricted-syntax': ['error', ...colorRestrictions],
    'vue/no-restricted-syntax': [
      'error',
      {
        selector: `VLiteral[value=${COLOR_LITERAL}]`,
        message: COLOR_MESSAGE,
      },
      ...colorRestrictions,
    ],
  },
}, {
  rules: {
    // как в прежнем .prettierrc: singleAttributePerLine
    'vue/max-attributes-per-line': ['error', { singleline: 1, multiline: 1 }],
    'vue/first-attribute-linebreak': ['error', { singleline: 'below', multiline: 'below' }],
  },
})
