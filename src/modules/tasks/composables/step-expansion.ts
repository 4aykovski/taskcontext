import type { Ref } from 'vue'
import type { Step } from '@/model'
import { ref, watch } from 'vue'

/** Элемент, умеющий забирать фокус: название шага или поле пустой строки. */
interface Focusable {
  focus: () => void
}

/** Поле черновика: к фокусу добавляется мигание подсказки. */
interface Blinking {
  blink: () => void
}

/** Раскрытия описаний шагов одного вида: набор id и хелперы шаблона. */
export interface StepExpansion {
  /** Раскрывает или сворачивает описание шага. */
  toggle: (stepId: string) => void

  /** Раскрыто ли описание шага. */
  isExpanded: (step: Step) => boolean

  /** Есть ли смысл в раскрытии: описание правится или текст уже есть. */
  isExpandable: (step: Step) => boolean

  /** id блока описания: у шеврона и предпросмотра один `aria-controls`. */
  descriptionId: (step: Step) => string
}

/** Фокус и подсказка вида: общая связка «Журнала» и «Цепочки». */
export interface StepViewFocus {
  /** Фокус на названии текущего шага. */
  focusCurrentTitle: () => void

  /** Фокус в поле пустой строки. */
  focusDraftInput: () => void

  /** Мигание подсказки поля черновика. */
  alertHint: () => void
}

/**
 * Механика раскрытия описаний, общая для «Журнала» и «Цепочки»: несколько
 * строк могут быть открыты сразу; раскрытие имеет смысл, пока описание
 * можно править (активная задача) или у шага есть текст; id блока
 * описания строится с префиксом вида, чтобы виды не спорили за один
 * `aria-controls`.
 */
export function createStepExpansion(prefix: string, editable: () => boolean): StepExpansion {
  /** Раскрытые описания: несколько строк лога могут быть открыты сразу. */
  const expanded = ref<Set<string>>(new Set())

  function toggle(stepId: string): void {
    if (expanded.value.has(stepId))
      expanded.value.delete(stepId)
    else
      expanded.value.add(stepId)
  }

  function isExpanded(step: Step): boolean {
    return expanded.value.has(step.id)
  }

  function isExpandable(step: Step): boolean {
    return editable() || step.description.length > 0
  }

  function descriptionId(step: Step): string {
    return `${prefix}-${step.id}`
  }

  return { toggle, isExpanded, isExpandable, descriptionId }
}

/**
 * Подъём строк черновика играет один раз — при клике по кружку в этом
 * виде: вид, смонтированный с уже открытым черновиком (смена вида),
 * строки заново не поднимает — смену вида показывает только обёртка
 * секции (§3.4). Общая связка «Журнала» и «Цепочки».
 */
export function createDraftRise(drafting: () => boolean): Readonly<Ref<boolean>> {
  const riseArmed = ref(false)

  watch(drafting, (now) => {
    if (now)
      riseArmed.value = true
  })

  return riseArmed
}

/**
 * Фокусы и подсказка вида: названия текущего шага и поля пустой строки
 * живут в своих компонентах, а общая связка снимает повтор из обоих
 * видов «Журнал» и «Цепочка».
 */
export function createStepViewFocus(
  title: Ref<Focusable | null>,
  draft: Ref<(Focusable & Blinking) | null>,
): StepViewFocus {
  return {
    focusCurrentTitle: () => title.value?.focus(),
    focusDraftInput: () => draft.value?.focus(),
    alertHint: () => draft.value?.blink(),
  }
}
