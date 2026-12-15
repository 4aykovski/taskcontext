<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { editAria, TEXTS } from './step-title.texts'

const props = defineProps<{
  /** Название шага — текущий текст. */
  title: string
  /** Правка разрешена: открытый шаг у активной задачи. */
  editable: boolean
}>()

const emit = defineEmits<{
  /** Новое название после обрезки пробелов: секция переименовывает им шаг. */
  commit: [title: string]
}>()

/**
 * Название шага с правкой прямо в тексте (дизайн §2.4.2, §3.5): название
 * текущего шага — кнопка (прототип `step__title-btn`), доступная по
 * `Tab`; `Enter`, `Space` и клик включают правку — поле без рамки того же
 * шрифта, `Enter` сохраняет, `Esc` отменяет, уход из поля сохраняет.
 * Пустое или не изменившееся название отменяет правку молча — прежнее
 * остаётся. Лимит названия — 300 символов на вводе. После сохранения и
 * отмены фокус возвращается к названию. Невыполнимость правки
 * (выполненный шаг, завершённая или архивная задача) даёт простой текст
 * без кнопки и подчёркивания — `Tab` через него не останавливается.
 * Ниже 768px тач-зона кнопки — 44px (дизайн §5.3): поля по вертикали
 * с компенсирующими полями, видимая высота текста не меняется.
 */
const locale = interfaceLocale()

const titleElement = ref<HTMLButtonElement | null>(null)

const inputElement = ref<HTMLInputElement | null>(null)

const editing = ref(false)

const draft = ref('')

/** Фокус на названии: цель expose для страницы (как у FocusBlock). */
function focus() {
  titleElement.value?.focus({ preventScroll: true })
}

defineExpose({ focus })

/** Включает правку: каретка в конец текста (прототип §2.4.2). */
function startEdit() {
  if (!props.editable)
    return

  draft.value = props.title

  editing.value = true

  void nextTick(() => {
    const input = inputElement.value

    if (!input)
      return

    input.focus()

    const end = input.value.length

    input.setSelectionRange(end, end)
  })
}

/**
 * Сохраняет правку: непустое и изменившееся название уходит наверх,
 * пустое или прежнее отменяет правку молча.
 */
function commit() {
  if (!editing.value)
    return

  const title = draft.value.trim()

  const changed = title !== '' && title !== props.title

  editing.value = false

  void nextTick(focus)

  if (changed)
    emit('commit', title)
}

/** `Esc` отменяет правку без сохранения, фокус возвращается к названию. */
function cancel() {
  if (!editing.value)
    return

  editing.value = false

  void nextTick(focus)
}
</script>

<template>
  <h3
    v-if="!editing"
    class="text-[17px] leading-snug font-semibold wrap-anywhere text-foreground md:text-[18px]"
  >
    <!-- Название текущего шага — кнопка: `Tab`, `Enter`/`Space` и клик
         начинают правку (дизайн §3.5: все действия доступны с клавиатуры). -->
    <button
      v-if="props.editable"
      ref="titleElement"
      type="button"
      class="relative cursor-text border-0 bg-transparent p-0 text-left text-[17px] leading-snug font-semibold wrap-anywhere text-foreground hover:underline hover:decoration-dotted hover:decoration-border-ctrl hover:underline-offset-5 md:text-[18px] max-md:-my-[10.5px] max-md:py-[10.5px]"
      :aria-label="editAria(props.title, locale)"
      @click="startEdit"
    >
      {{ props.title }}
    </button>

    <span
      v-else
    >
      {{ props.title }}
    </span>
  </h3>

  <input
    v-else
    ref="inputElement"
    v-model="draft"
    type="text"
    :maxlength="300"
    :aria-label="resolveText(TEXTS.titleAria, locale)"
    class="w-full border-none bg-transparent p-0 text-[17px] leading-snug font-semibold text-foreground focus:outline-none md:text-[18px]"
    @keydown.enter.prevent="commit"
    @keydown.esc.prevent="cancel"
    @blur="commit"
  >
</template>
