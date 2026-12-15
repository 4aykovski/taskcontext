import type { Ref } from 'vue'
import { ref, watch } from 'vue'

/** Набранное название следующего шага черновика на уровне секции. */
export interface StepDraftText {
  /** Набранный, но ещё не отправленный текст строки черновика. */
  text: Readonly<Ref<string>>

  /** Пишет набор из поля: источник текста один, на секцию. */
  set: (title: string) => void

  /** Стирает текст: черновик закончился или задача страницы сменилась. */
  reset: () => void
}

/**
 * Текст пустой строки черновика завершения на уровне секции (решения
 * §2 п.15): каждый вид — «Журнал» и «Цепочка» — монтирует свой
 * `NextStepInput`, и живущий в поле локальный набор терялся бы на смене
 * вида «Журнал ↔ Цепочка». Текст один на секцию шагов: поля обоих видов
 * читают его и пишут в него. Черновик закончился (`draftingStepId` стал
 * null: `advance`, отмена, `Esc`, уход с маршрута) — текст стирается,
 * следующий черновик начинается с пустой строки.
 */
export function createStepDraftText(
  draftingStepId: Readonly<Ref<string | null>>,
): StepDraftText {
  const text = ref('')

  watch(draftingStepId, (stepId) => {
    if (stepId === null)
      text.value = ''
  })

  return {
    text,

    set: (value) => {
      text.value = value
    },

    reset: () => {
      text.value = ''
    },
  }
}
