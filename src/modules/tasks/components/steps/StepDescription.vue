<script setup lang="ts">
import type { Step } from '@/model'
import { PhCheck } from '@phosphor-icons/vue'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { resolveText } from '@/model'
import { isSubmitShortcut } from '@/modules/tasks/composables/keyboard'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { useTaskGateway } from '@/modules/tasks/composables/page-host'
import { createDescriptionAutosave } from '@/modules/tasks/composables/use-description-autosave'
import { growTextarea } from './fit-textarea-height'
import { addAria, editorAria, showAria, TEXTS } from './step-description.texts'

const props = defineProps<{
  /** Шаг, чьё описание показывается. */
  step: Step
  /** Раскрыто ли описание. */
  expanded: boolean
  /** Правка разрешена: активная задача. */
  editable: boolean
  /** id задачи для шлюза `updateStep`. */
  taskId: string
  /** id блока развёрнутого описания для `aria-controls`. */
  descriptionId: string
}>()

const emit = defineEmits<{
  toggle: []
  /** Шаг после успешного автосохранения: секция применяет его к документу. */
  saved: [step: Step]
  /** Конфликт — документ меняли в другом месте: секция перечитывает его молча. */
  conflict: []
}>()

const locale = interfaceLocale()

/**
 * Описание шага (дизайн §2.4.2): свёрнутое — первая строка `--fg-3` с
 * градиентной полосой в 0.6 строки (текст, влезающий в одну строку,
 * показан целиком) или «Добавить описание…» у шага без текста; у
 * выполненного шага без текста такой строки нет. Развёрнутое — правка
 * прямо в тексте `--fg-2` без подложки и рамки, каретка в конце; отделено
 * от заголовка шага тонкой линией `--border`; высота редактора следует
 * за содержимым (`fit-textarea-height`) — без внутренней прокрутки при
 * вводе; высота появляется сразу, содержимое проявляется за 150 мс.
 * Сохранение — автосохранение с задержкой (`use-description-autosave`),
 * `Ctrl/⌘+Enter` отправляет правку сразу; у задачи не в работе описание
 * раскрывается, но не редактируется.
 */
const gateway = useTaskGateway()

const textElement = ref<HTMLTextAreaElement | null>(null)

const previewElement = ref<HTMLElement | null>(null)

/** Локальный текст редактора; сохранённый приходит при раскрытии. */
const draft = ref('')

/** Полоса затемнения ставится только тексту, который правда обрезан. */
const clamped = ref(false)

const autosave = createDescriptionAutosave({
  taskId: props.taskId,
  // Язык тостов ошибок — язык Obsidian (ADR 0008).
  locale,
  save: text => gateway.updateStep(props.taskId, props.step.id, { description: text }),
  onSaved: step => emit('saved', step),
  onConflict: () => emit('conflict'),
})

/** Каретка в конец текста при раскрытии (прототип §2.4.2). */
function focusEditorAtEnd() {
  const input = textElement.value

  if (!input)
    return

  input.focus()

  const end = input.value.length

  input.setSelectionRange(end, end)
}

watch(() => props.expanded, (expanded, was) => {
  if (expanded && !was) {
    draft.value = props.step.description

    void nextTick(() => {
      growTextarea(textElement.value)

      focusEditorAtEnd()
    })
  }

  if (!expanded && was)
    void autosave.flush()
})

// Перечитанный документ (конфликт, другая вкладка) обновляет свёрнутый
// предпросмотр; открытый редактор правки не перезаписывает.
watch(() => props.step.description, (description) => {
  if (!props.expanded)
    draft.value = description
})

/** Уход со страницы и сворачивание секцией: правка уходит сразу. */
onBeforeUnmount(() => {
  void autosave.flush()

  autosave.dispose()
})

/** Ввод: текст ждёт сохранения 800 мс после последнего нажатия, высота следует за текстом. */
function onInput() {
  growTextarea(textElement.value)

  autosave.schedule(draft.value)
}

/** `Ctrl/⌘+Enter` отправляет правку сразу (дизайн §3.5). */
function onKeydown(event: KeyboardEvent) {
  if (isSubmitShortcut(event)) {
    event.preventDefault()

    void autosave.flush()
  }
}

/** Уход из поля: правка уходит сразу. */
function onBlur() {
  void autosave.flush()
}

/** Замер обрезки после отрисовки предпросмотра и смены текста. */
function measureClamp() {
  const element = previewElement.value

  clamped.value = !!element && element.scrollHeight > element.clientHeight
}

watch(() => [props.step.description, props.expanded], () => {
  if (!props.expanded && props.step.description)
    void nextTick(measureClamp)
}, { immediate: true })
</script>

<template>
  <!-- Свёрнутое: предпросмотр первой строки или «Добавить описание…».
       Ниже 768px тач-зона — 44px (дизайн §5.3), текст видимого размера. -->
  <button
    v-if="!props.expanded && (props.step.description || (props.editable && !props.step.done))"
    type="button"
    class="block border-0 bg-transparent p-0 text-left text-sm leading-normal text-fg-3 transition-colors duration-100 hover:text-fg-2 focus-visible:outline-2 focus-visible:outline-ring max-md:-my-[11.5px] max-md:py-[11.5px]"
    :aria-expanded="false"
    :aria-controls="props.descriptionId"
    :aria-label="props.step.description ? showAria(props.step.title, locale) : addAria(props.step.title, locale)"
    @click="emit('toggle')"
  >
    <span
      v-if="props.step.description"
      ref="previewElement"
      class="block max-h-[2.55em] overflow-hidden wrap-anywhere whitespace-pre-wrap"
      :class="clamped ? '[mask-image:linear-gradient(to_bottom,var(--color-foreground)_1.45em,transparent_2.4em)]' : ''"
    >
      {{ props.step.description }}
    </span>

    <span
      v-else
    >
      {{ resolveText(TEXTS.addDescription, locale) }}
    </span>
  </button>

  <!-- Развёрнутое: высота сразу, содержимое проявляется за 150 мс; от
       заголовка шага отделяется тонкой линией --border (дизайн §2.4.2). -->
  <div
    v-else-if="props.expanded"
    :id="props.descriptionId"
    class="border-t border-border pt-2 animate-in fade-in-0 duration-150 motion-reduce:duration-0"
  >
    <textarea
      v-if="props.editable"
      ref="textElement"
      v-model="draft"
      rows="2"
      :maxlength="10000"
      :aria-label="editorAria(props.step.title, locale)"
      :placeholder="resolveText(TEXTS.editorPlaceholder, locale)"
      class="w-full resize-none border-none bg-transparent p-0 text-sm leading-normal text-fg-2 placeholder:text-fg-3 focus:outline-none"
      @input="onInput"
      @keydown="onKeydown"
      @blur="onBlur"
    />

    <p
      v-else
      class="wrap-anywhere whitespace-pre-wrap text-sm leading-normal text-fg-2"
    >
      {{ props.step.description }}
    </p>

    <!-- «Сохранено» после успешной автосохранки (решения §2 п.3). -->
    <div
      v-if="props.editable"
      class="mt-1 flex justify-end"
    >
      <span
        v-if="autosave.savedVisible.value"
        class="inline-flex items-center gap-1 rounded-md bg-success-bg px-1.5 py-0.5 text-xs text-success transition-opacity duration-150"
      >
        <PhCheck
          :size="12"
          aria-hidden="true"
        />

        {{ resolveText(TEXTS.saved, locale) }}
      </span>
    </div>
  </div>
</template>
