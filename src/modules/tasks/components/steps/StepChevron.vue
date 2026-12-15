<script setup lang="ts">
import { PhCaretRight } from '@phosphor-icons/vue'
import { computed, ref, watch } from 'vue'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { hideAria } from './step-chevron.texts'
import { addAria, showAria } from './step-description.texts'

const props = defineProps<{
  /** Раскрыто ли описание шага. */
  expanded: boolean
  /** id блока описания для `aria-controls`. */
  controls: string
  /** Название шага: шеврон называет свой шаг, а не «описание шага» вообще. */
  stepTitle: string
  /** Есть ли у шага текст: без него шеврон предлагает добавить описание. */
  hasText: boolean
}>()

const emit = defineEmits<{
  toggle: []
}>()

/**
 * Кнопка-шеврон раскрытия описания шага (дизайн §2.4.2, §5.4): поворот
 * на 90° за 160 мс, `aria-expanded` и `aria-controls` на блок описания;
 * после сворачивания забирает фокус — следующая клавиша снова управляет
 * описанием. Имя называет свой шаг («Показать описание шага «…»»), у шага
 * без текста — «Добавить описание шага «…»», как у предпросмотра.
 */
const locale = interfaceLocale()

const buttonElement = ref<HTMLButtonElement | null>(null)

/** Имя для экранных дикторов: свой шаг и своё действие (дизайн §5.4). */
const label = computed(() => {
  if (props.expanded)
    return hideAria(props.stepTitle, locale)

  return props.hasText
    ? showAria(props.stepTitle, locale)
    : addAria(props.stepTitle, locale)
})

function focus() {
  buttonElement.value?.focus()
}

defineExpose({ focus })

// Свернули — фокус на шевроне (прототип: раскрытие возвращает фокус
// на переключатель).
watch(() => props.expanded, (expanded, was) => {
  if (!expanded && was)
    focus()
})
</script>

<template>
  <button
    ref="buttonElement"
    type="button"
    class="grid size-6 shrink-0 place-items-center rounded-[6px] text-fg-3 transition-colors duration-100 hover:text-fg-2 focus-visible:outline-2 focus-visible:outline-ring max-md:-mr-2 max-md:size-11"
    :aria-expanded="props.expanded"
    :aria-controls="props.controls"
    :aria-label="label"
    @click="emit('toggle')"
  >
    <PhCaretRight
      :size="16"
      aria-hidden="true"
      class="transition-transform duration-[160ms] motion-reduce:duration-0"
      :class="props.expanded ? 'rotate-90' : ''"
    />
  </button>
</template>
