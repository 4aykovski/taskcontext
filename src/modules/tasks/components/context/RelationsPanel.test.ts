import type { Task, TaskRelation } from '@/model'
import { readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { compileScript, parse, registerTS } from '@vue/compiler-sfc'
import { afterEach, describe, expect, it, mock } from 'bun:test'
import { createApp, h, nextTick, ref } from 'vue'
import { resolveText } from '@/model'
import { shimAttribute, shimChildren, shimDispatch, shimFocused, shimSelection } from '@/views/dom.test-helpers'
import { createPortalHost, PORTAL_TARGET_KEY } from '@/views/portal'
import { RELATIONS_DEPS } from '../../composables/relations-deps'
import { TEXTS } from './RelationsPanel.texts'

/**
 * Правка пояснения на месте (4.3) — панель монтируется целиком на
 * подставке DOM (`src/views/dom.test-helpers.ts`).
 *
 * Регрессия ссылок в шаблоне (ревью тикета #20): строковый `ref` внутри
 * `v-for` в Vue 3.5 собирается в массив — `explanationInput.value` был
 * массивом, `input.focus()` бросал TypeError, и поле открывалось без
 * каретки. Тест открывает правку кликом по строке пояснения и требует
 * фокус и каретку в конце прежнего текста.
 */

// bun test не собирает `.vue`: загрузчик ставится до первого импорта
// панели. `compileScript` с `inlineTemplate` складывает `<script setup>`
// и шаблон в один TS-модуль; типы в `defineProps` выводит TypeScript
// (peer-зависимость Vue) — регистрируется ленивым `registerTS` при первом
// `.vue`, чтение файлов тип-резолвера идёт через `fs`. Плагин живёт в
// самом тесте, а не в preload: он тянет compiler-sfc и typescript, чья
// загрузка до подмен `obsidian` ломает их интерцепцию в соседних файлах.

/** Синхронный require для registerTS: тип-резолверу compiler-sfc нужен модуль typescript. */
const requireTypeScript = createRequire(import.meta.url)

const fs = {
  fileExists(path: string): boolean {
    try {
      return statSync(path).isFile()
    }
    catch {
      return false
    }
  },
  readFile(path: string): string {
    return readFileSync(path, 'utf-8')
  },
}

Bun.plugin({
  name: 'taskcontext:vue-sfc-test',
  setup(builder) {
    builder.onLoad({ filter: /\.vue$/ }, async (args) => {
      registerTS(() => requireTypeScript('typescript'))
      const { descriptor } = parse(await Bun.file(args.path).text(), { filename: args.path })
      const script = compileScript(descriptor, { id: 'test', inlineTemplate: true, fs })
      return { contents: script.content, loader: 'ts' }
    })
  },
})

// Пакет `obsidian` в bun — только типы, модуля не существует: подмена
// ставится до импорта панели, а `locale.ts` и сам SFC (через неё) читают
// obsidian статически — поэтому оба импортируются динамически после
// подмены, как в locale.test.ts и navigator.test.ts.
mock.module('obsidian', () => ({
  moment: Object.assign(() => 'ru', { locale: () => 'ru' }),
}))

// Позиционирование поппера floating-ui меряет настоящий DOM — подставке
// нечего мерить: useFloating отвечает готовым состоянием, middleware —
// пустыми объектами. Модуль трогает только открытая подсказка, соседние
// тесты его не импортируют.
const stubMiddleware = (): object => ({})
mock.module('@floating-ui/vue', () => ({
  arrow: stubMiddleware,
  autoUpdate: () => () => {},
  flip: stubMiddleware,
  hide: stubMiddleware,
  limitShift: stubMiddleware,
  offset: stubMiddleware,
  shift: stubMiddleware,
  size: stubMiddleware,
  useFloating: () => ({
    floatingStyles: ref({ position: 'absolute', top: '0', left: '0', transform: 'translate(0, 0)' }),
    // Строка «сторона-выравнивание» в ref: reka-ui режет её на сторону и выравнивание.
    placement: ref('bottom'),
    isPositioned: ref(true),
    update: () => {},
    middlewareData: ref({ transformOrigin: { x: '50%', y: '100%' }, hide: {}, arrow: {} }),
  }),
}))

const { default: RelationsPanel } = await import('./RelationsPanel.vue')
const { interfaceLocale } = await import('../../composables/locale')

const T0 = '2026-12-14T09:41:00Z'
const TASK_ID = '01ARZ3NDEKTSV4RRFFQ6G00001'
const NEIGHBOUR_ID = '01ARZ3NDEKTSV4RRFFQ6G00002'
const RELATION_ID = `relates:${TASK_ID}:${NEIGHBOUR_ID}`

/** Задача со связью «связана с»; пояснение nullable — без него строка «Добавить пояснение…». */
function taskWithRelation(explanation: string | null): Task {
  const relation: TaskRelation = {
    id: RELATION_ID,
    from_id: TASK_ID,
    to_id: NEIGHBOUR_ID,
    type: 'relates',
    explanation,
    created_at: null,
    other: { id: NEIGHBOUR_ID, title: 'Соседняя задача', status: 'active', category: null },
  }
  return {
    id: TASK_ID,
    title: 'Общая командная строка',
    focus: '',
    category: null,
    tags: [],
    deadline: null,
    status: 'active',
    created_at: T0,
    updated_at: T0,
    completed_at: null,
    archived_at: null,
    current_step: null,
    steps_done: 0,
    open_questions: 0,
    steps: [],
    plan: [],
    notes: [],
    links: [],
    questions: [],
    relations: [relation],
  }
}

/** Панель не выполняет операций в этих тестах: неожиданный вызов шлюза — ошибка теста. */
function unusedGateway(): never {
  throw new Error('шлюз не должен вызываться в этом тесте')
}

/** Смонтированные панели: afterEach снимает приложения — панель не остаётся в документе подставки. */
const mounted: Array<() => void> = []

/**
 * Монтирует панель с зависимостями вкладки «Связи»; целей у формы нет —
 * список связей рисуется всегда. Порядок монтирования — как в виде
 * (`mountViewScreen`): хост порталов — сосед корня Vue, тултипы уходят
 * в него по селектору.
 */
function mountPanel(task: Task): { container: HTMLElement } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const portal = createPortalHost(container)
  const vueRoot = document.createElement('div')
  container.appendChild(vueRoot)
  const app = createApp({ render: () => h(RelationsPanel, { task, targets: [] }) })
  app.provide(RELATIONS_DEPS, {
    gateway: { createRelation: unusedGateway, deleteRelation: unusedGateway, updateRelation: unusedGateway },
    navigator: { openTask: unusedGateway, openLocalGraph: unusedGateway },
  })
  app.provide(PORTAL_TARGET_KEY, portal.selector)
  app.mount(vueRoot)
  mounted.push(() => {
    app.unmount()
    portal.element.remove()
  })
  return { container }
}

afterEach(() => {
  for (const unmount of mounted.splice(0))
    unmount()
})

/** Обход подставки: селекторов у неё нет, узел ищется по атрибуту. */
function findByAttr(root: Element, name: string, value: string): Element | null {
  const walk = (node: Element): Element | null => {
    for (const child of shimChildren(node)) {
      if (shimAttribute(child, name) === value)
        return child
      const found = walk(child)
      if (found !== null)
        return found
    }
    return null
  }
  return walk(root)
}

describe('правка пояснения на месте — фокус и каретка', () => {
  it('после открытия правки фокус в поле, каретка в конце прежнего текста', async () => {
    const explanation = 'старое пояснение'
    const { container } = mountPanel(taskWithRelation(explanation))

    const line = findByAttr(container, 'data-testid', `relations-explanation-${RELATION_ID}`)
    expect(line).not.toBeNull()
    shimDispatch(line!, new Event('click'))

    // Открытие правки: пересчёт списка и поле в одном тике, фокус панель
    // ставит колбеком nextTick после перерисовки — второй тик доводит его.
    await nextTick()
    await nextTick()

    const input = findByAttr(container, 'data-testid', `relations-explanation-input-${RELATION_ID}`)
    expect(input).not.toBeNull()
    expect(shimFocused(input!)).toBe(true)
    expect((input as unknown as HTMLInputElement).value).toBe(explanation)
    expect(shimSelection(input!)).toEqual({ start: explanation.length, end: explanation.length })
  })
})

describe('иконная кнопка «На графе» — подсказка (тикет #18)', () => {
  it('подпись кнопки — из таблицы TEXTS по локали интерфейса', () => {
    const { container } = mountPanel(taskWithRelation(null))

    const button = findByAttr(container, 'data-testid', 'relations-show-on-graph')
    expect(button).not.toBeNull()
    expect(shimAttribute(button!, 'aria-label')).toBe(resolveText(TEXTS.showOnGraph, interfaceLocale()))
  })

  it('открытая подсказка показывает тот же текст в хосте порталов', async () => {
    const { container } = mountPanel(taskWithRelation(null))

    const button = findByAttr(container, 'data-testid', 'relations-show-on-graph')!

    // Фокус триггера открывает подсказку без задержки (reka-ui), а содержимое
    // собирает отложенный компонент reka-ui: его модуль грузится настоящим
    // импортом и промиса наружу не даёт, детерминированного управления временем
    // здесь нет — flush'им тики и макротаски, пока содержимое не появится
    // (сигнал появлением сам тест и ловит, цикл ограничен).
    shimDispatch(button, new Event('focus'))
    let tooltip: Element | null = null
    for (let i = 0; i < 100 && tooltip === null; i += 1) {
      await nextTick()
      tooltip = findByAttr(document.body, 'role', 'tooltip')
      if (tooltip === null)
        await new Promise(resolve => setTimeout(resolve, 0))
    }

    // Контракт тултипа: триггер ссылается скрытое описание (role="tooltip"),
    // видимый текст лежит в содержимом подсказки.
    const describedBy = shimAttribute(button, 'aria-describedby')
    expect(describedBy).not.toBeNull()
    expect(tooltip).not.toBeNull()
    expect(shimAttribute(tooltip!, 'id')).toBe(describedBy)
    const content = findByAttr(document.body, 'data-slot', 'tooltip-content')
    expect(content).not.toBeNull()
    expect(content!.textContent?.trim()).toBe(resolveText(TEXTS.showOnGraph, interfaceLocale()))
  })
})
