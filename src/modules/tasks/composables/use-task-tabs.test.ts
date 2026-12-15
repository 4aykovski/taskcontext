import { describe, expect, it } from 'bun:test'
import { readonly, ref } from 'vue'
import { createTaskTabs, STEPS_TAB_ID } from './use-task-tabs'

const CONTEXT = ['notes', 'links']

describe('createTaskTabs', () => {
  it('в узкой раскладке по умолчанию открывает «Шаги»', () => {
    const handle = createTaskTabs(readonly(ref(false)), CONTEXT)

    expect(handle.active.value).toBe(STEPS_TAB_ID)
  })

  it('в широкой раскладке открывает первую контекстную вкладку', () => {
    const handle = createTaskTabs(readonly(ref(true)), CONTEXT)

    expect(handle.active.value).toBe('notes')
  })

  it('переход в узкую раскладку открывает «Шаги»', () => {
    const wide = ref(true)

    const handle = createTaskTabs(readonly(wide), CONTEXT)

    handle.setActive('links')

    wide.value = false

    expect(handle.active.value).toBe(STEPS_TAB_ID)
  })

  it('переход в широкую раскладку с «Шагов» открывает первую контекстную', () => {
    const wide = ref(false)

    const handle = createTaskTabs(readonly(wide), CONTEXT)

    wide.value = true

    expect(handle.active.value).toBe('notes')
  })

  it('ручной выбор контекстной вкладки смену раскладки переживает', () => {
    const wide = ref(false)

    const handle = createTaskTabs(readonly(wide), CONTEXT)

    handle.setActive('links')

    wide.value = true

    expect(handle.active.value).toBe('links')
  })

  it('неизвестный id не меняет выбор', () => {
    const handle = createTaskTabs(readonly(ref(false)), CONTEXT)

    handle.setActive('bogus')

    expect(handle.active.value).toBe(STEPS_TAB_ID)
  })
})
