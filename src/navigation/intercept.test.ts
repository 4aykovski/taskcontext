import type { App, ViewState, WorkspaceLeaf } from 'obsidian'
import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test'

/**
 * Подменённый vault: путь → файл; кэш метаданных: путь → свойства.
 * Файлы без записи в кэше ведут себя как непроиндексированные заметки.
 */
const vaultFiles = new Map<string, unknown>()
const fileCaches = new Map<string, { frontmatter?: Record<string, unknown> }>()

const FAKE_APP = {
  vault: { getAbstractFileByPath: (path: string) => vaultFiles.get(path) ?? null },
  metadataCache: { getFileCache: (file: { path: string }) => fileCaches.get(file.path) ?? null },
} as unknown as App

/** Файл для подменённого vault: класс из подменённого модуля — проверка instanceof. */
class FakeTFile {
  path: string
  extension = 'md'
  constructor(path: string) {
    this.path = path
  }
}

/**
 * Лист на подменённом классе: настоящий метод прототипа записывает то, что
 * дошло до Obsidian. Обёртка перехвата вызывает его с переписанным состоянием.
 */
class FakeWorkspaceLeaf {
  readonly viewStates: ViewState[] = []

  async setViewState(state: ViewState, _eState?: unknown): Promise<void> {
    this.viewStates.push(state)
  }
}

/** В bun у пакета obsidian только типы: модуль подменяется целиком. */
mock.module('obsidian', () => ({
  TFile: FakeTFile,
  WorkspaceLeaf: FakeWorkspaceLeaf,
}))

// Динамический импорт обязателен: подмена модуля должна отработать до первой загрузки.
const { VIEW_TYPE_TASK } = await import('@/views/view-types')
const { OpenInterceptor } = await import('./intercept')

/** Структура перехватчика под тестом: вместо типа из динамического импорта. */
interface InterceptorUnderTest {
  install: () => boolean
  readonly installed: boolean
  uninstall: () => void
  rememberMarkdownChoice: (leaf: WorkspaceLeaf) => void
  forgetMarkdownChoice: (leaf: WorkspaceLeaf) => void
}

/** Регистрирует заметку: с маркером `taskcontext: task` или без. */
function noteFile(path: string, marked = false): void {
  vaultFiles.set(path, new FakeTFile(path))
  if (marked)
    fileCaches.set(path, { frontmatter: { taskcontext: 'task' } })
}

/** Состояние markdown-вида для пути — то, что Obsidian передаёт при открытии файла. */
function markdownState(path: string): ViewState {
  return { type: 'markdown', state: { file: path } }
}

const warnings: string[] = []
let warnSpy: ReturnType<typeof spyOn>

/** Перехватчик текущего теста: afterEach снимает его патч с прототипа. */
let interceptor: InterceptorUnderTest | null = null

function makeInterceptor(): InterceptorUnderTest {
  interceptor = new OpenInterceptor(FAKE_APP)
  return interceptor
}

beforeEach(() => {
  vaultFiles.clear()
  fileCaches.clear()
  warnings.length = 0
  warnSpy = spyOn(console, 'warn').mockImplementation((...args: unknown[]) => warnings.push(args.join(' ')))
})

afterEach(() => {
  interceptor?.uninstall()
  interceptor = null
  warnSpy.mockRestore()
})

describe('OpenInterceptor: перехват открытия (ADR 0011)', () => {
  it('install ставит обёртку, файл с маркером открывается видом задачи', async () => {
    noteFile('Задачи/Дизайн.md', true)
    const interceptor = makeInterceptor()
    expect(interceptor.install()).toBe(true)
    expect(interceptor.installed).toBe(true)

    const leaf = new FakeWorkspaceLeaf()
    await (leaf as unknown as WorkspaceLeaf).setViewState(markdownState('Задачи/Дизайн.md'))

    expect(leaf.viewStates[0]).toEqual({ type: VIEW_TYPE_TASK, state: { file: 'Задачи/Дизайн.md' } })
  })

  it('файл без маркера доходит до Obsidian без изменений', async () => {
    noteFile('Заметки/Обычная.md', false)
    const interceptor = makeInterceptor()
    interceptor.install()

    const leaf = new FakeWorkspaceLeaf()
    await (leaf as unknown as WorkspaceLeaf).setViewState(markdownState('Заметки/Обычная.md'))

    expect(leaf.viewStates[0]).toEqual(markdownState('Заметки/Обычная.md'))
  })

  it('не-markdown состояние перехвата не проходит', async () => {
    noteFile('Задачи/Дизайн.md', true)
    const interceptor = makeInterceptor()
    interceptor.install()

    const leaf = new FakeWorkspaceLeaf()
    await (leaf as unknown as WorkspaceLeaf).setViewState({ type: 'empty', state: {} })

    expect(leaf.viewStates[0]).toEqual({ type: 'empty', state: {} })
  })

  it('rememberMarkdownChoice помечает вкладку — перехват её не трогает; forgetMarkdownChoice возвращает перехват', async () => {
    noteFile('Задачи/Дизайн.md', true)
    const interceptor = makeInterceptor()
    interceptor.install()
    const leaf = new FakeWorkspaceLeaf()
    const workspaceLeaf = leaf as unknown as WorkspaceLeaf

    interceptor.rememberMarkdownChoice(workspaceLeaf)
    await workspaceLeaf.setViewState(markdownState('Задачи/Дизайн.md'))
    expect(leaf.viewStates[0]).toEqual(markdownState('Задачи/Дизайн.md'))

    interceptor.forgetMarkdownChoice(workspaceLeaf)
    await workspaceLeaf.setViewState(markdownState('Задачи/Дизайн.md'))
    expect(leaf.viewStates[1]).toEqual({ type: VIEW_TYPE_TASK, state: { file: 'Задачи/Дизайн.md' } })
  })

  it('uninstall снимает обёртку: метод прототипа возвращён и перехвата больше нет', async () => {
    noteFile('Задачи/Дизайн.md', true)
    const before = FakeWorkspaceLeaf.prototype.setViewState
    const interceptor = makeInterceptor()
    interceptor.install()
    expect(FakeWorkspaceLeaf.prototype.setViewState).not.toBe(before)

    interceptor.uninstall()
    expect(interceptor.installed).toBe(false)
    expect(FakeWorkspaceLeaf.prototype.setViewState).toBe(before)

    const leaf = new FakeWorkspaceLeaf()
    await (leaf as unknown as WorkspaceLeaf).setViewState(markdownState('Задачи/Дизайн.md'))
    expect(leaf.viewStates[0]).toEqual(markdownState('Задачи/Дизайн.md'))
  })

  it('без setViewState у прототипа перехват не включается — предупреждение и false', () => {
    const original = FakeWorkspaceLeaf.prototype.setViewState
    // Внутренности Obsidian изменились: метод не найден.
    Reflect.deleteProperty(FakeWorkspaceLeaf.prototype, 'setViewState')

    const interceptor = makeInterceptor()
    expect(interceptor.install()).toBe(false)
    expect(interceptor.installed).toBe(false)
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('перехват')

    FakeWorkspaceLeaf.prototype.setViewState = original
  })
})
