import { describe, expect, it } from 'bun:test'
import { createFirstStepText } from './use-first-step-text'

/**
 * Текст пустой строки первого шага живёт на уровне секции шагов: смена
 * вида «Журнал ↔ Цепочка» перемонтирует поля, но набор не теряется.
 */

describe('createFirstStepText', () => {
  it('набранное название переживает смену вида: оба поля читают один текст', () => {
    const firstStepText = createFirstStepText()

    // Поле «Журнала» набирает название…
    firstStepText.set('Разобрать входящие')

    // …вид меняется — поле «Цепочки» читает тот же набор, пустоты нет.
    expect(firstStepText.title.value).toBe('Разобрать входящие')
  })

  it('правка из другого вида пишется в тот же текст', () => {
    const firstStepText = createFirstStepText()

    firstStepText.set('Разобрать')

    firstStepText.set('Разобрать входящие')

    expect(firstStepText.title.value).toBe('Разобрать входящие')
  })

  it('создание шага стирает набор: строка больше не показывает старый текст', () => {
    const firstStepText = createFirstStepText()

    firstStepText.set('Разобрать входящие')

    firstStepText.reset()

    expect(firstStepText.title.value).toBe('')
  })

  it('новая секция начинается с пустой строки', () => {
    expect(createFirstStepText().title.value).toBe('')
  })
})
