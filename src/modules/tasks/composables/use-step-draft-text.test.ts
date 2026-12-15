import { describe, expect, it } from 'bun:test'
import { nextTick, ref } from 'vue'
import { createStepDraftText } from './use-step-draft-text'

/**
 * Текст пустой строки черновика живёт на уровне секции шагов: смена вида
 * «Журнал ↔ Цепочка» перемонтирует поле, но набор не теряется; конец
 * черновика стирает набор.
 */

describe('createStepDraftText', () => {
  it('набранное название переживает смену вида: оба поля читают один текст', () => {
    const draftingStepId = ref<string | null>('step-1')
    const view = ref<'journal' | 'chain'>('journal')

    const draftText = createStepDraftText(draftingStepId)

    // Поле «Журнала» набирает название…
    draftText.set('Ответить на письмо')

    // …вид меняется — поле «Цепочки» читает тот же набор, пустоты нет.
    view.value = 'chain'

    expect(draftText.text.value).toBe('Ответить на письмо')
    expect(view.value).toBe('chain')
  })

  it('конец черновика стирает набор: следующий начинается с пустой строки', async () => {
    const draftingStepId = ref<string | null>('step-1')

    const draftText = createStepDraftText(draftingStepId)

    draftText.set('Ответить на письмо')

    draftingStepId.value = null

    await nextTick()

    expect(draftText.text.value).toBe('')
  })

  it('новый черновик того же шага старый текст не возвращает', async () => {
    const draftingStepId = ref<string | null>('step-1')

    const draftText = createStepDraftText(draftingStepId)

    draftText.set('Ответить на письмо')

    draftingStepId.value = null

    await nextTick()

    draftingStepId.value = 'step-1'

    await nextTick()

    expect(draftText.text.value).toBe('')
  })
})
