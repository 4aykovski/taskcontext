<script setup lang="ts">
import type { Task } from '@/model'
import type { TaskFormValues } from '@/modules/tasks/composables/create-request'
import { PhCircleNotch } from '@phosphor-icons/vue'
import { onMounted, ref } from 'vue'
import { resolveText } from '@/model'
import { useFormSuggestions } from '@/modules/tasks/composables/form-suggestions'
import { isCancelShortcut, isSubmitShortcut } from '@/modules/tasks/composables/keyboard'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { useTaskGateway } from '@/modules/tasks/composables/page-host'
import { errorText, fieldErrorTexts, isNotFoundError } from '@/modules/tasks/composables/task-errors'
import { buildUpdateRequest, taskFormValues } from '@/modules/tasks/composables/update-request'
import Button from '@/shared/ui/button/Button.vue'
import { TEXTS } from './task-details-form.texts'
import TaskFormFields from './TaskFormFields.vue'

const props = defineProps<{ task: Task }>()

const emit = defineEmits<{
  /** Правка сохранена: наружу — сохранённый документ. */
  saved: [task: Task]
  /** Отмена: режим чтения с прежним документом. */
  cancel: []
  /** Задача исчезла: страница переходит в состояние «не найдено». */
  notFound: []
}>()

/**
 * Форма деталей задачи (дизайн §2.4.1): блок фокуса превращается в форму —
 * общие поля `TaskFormFields`. Сохранение — только изменившиеся поля;
 * `Ctrl/⌘+Enter` сохраняет, `Esc` отменяет (пока запрос идёт —
 * игнорируется); уход со страницы отбрасывает правки. Экранное название
 * остаётся доступным ассистивным технологиям: sr-only `h1`.
 */
const locale = interfaceLocale()

const gateway = useTaskGateway()

const form = ref<TaskFormValues>(taskFormValues(props.task))
const fieldErrors = ref<Record<string, string>>({})
const formError = ref<string | null>(null)
const submitting = ref(false)

const { categorySuggestions, tagSuggestions } = useFormSuggestions()

const formElement = ref<HTMLFormElement | null>(null)

onMounted(() => {
  // Вход в режим — фокус в поле «Название» (дизайн §2.4.4).
  formElement.value?.querySelector<HTMLInputElement>('#task-title')?.focus()
})

// Esc отменяет правку; пока запрос выполняется, игнорируется и страницу
// не покидает (дизайн §3.5). Слушатель — на элементе формы: собственный
// слушатель `keydown` у окна один, он в `src/hotkeys` (AGENTS.md).
function onKeydown(event: KeyboardEvent) {
  if (isCancelShortcut(event, submitting.value)) {
    event.preventDefault()
    emit('cancel')

    return
  }

  if (isSubmitShortcut(event)) {
    event.preventDefault()
    void submit()
  }
}

async function submit() {
  if (submitting.value)
    return

  const body = buildUpdateRequest(form.value, props.task)

  // Сохранение без изменений — выход в чтение без запроса.
  if (Object.keys(body).length === 0) {
    emit('cancel')

    return
  }

  submitting.value = true
  fieldErrors.value = {}
  formError.value = null

  try {
    const task = await gateway.updateTask(props.task.id, body)
    emit('saved', task)
  }
  catch (cause) {
    if (isNotFoundError(cause)) {
      emit('notFound')

      return
    }

    // Ошибка без карты полей (сеть, 500) — общий текст на форме; значения
    // полей остаются как введены.
    const fields = fieldErrorTexts(cause, interfaceLocale())
    fieldErrors.value = fields ?? {}
    if (!fields)
      formError.value = errorText(cause, TEXTS.saveFailed, locale)
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <!-- Блок фокуса в режиме правки: тот же самый тёмный фон и радиус. -->
  <section
    class="grid gap-4 rounded-[20px] bg-focus-bg p-6 max-md:p-4"
    :aria-labelledby="`task-title-${props.task.id}`"
  >
    <!-- Экранное название доступно диктору, пока блок подменён формой
         (прототип держит sr-only h1 с tabindex="-1"). -->
    <h1
      :id="`task-title-${props.task.id}`"
      tabindex="-1"
      class="sr-only"
    >
      {{ props.task.title }}
    </h1>

    <!-- novalidate: правила полей — в модели (@/model), ошибки ложатся под поля. -->
    <form
      ref="formElement"
      novalidate
      class="grid gap-4"
      :aria-label="resolveText(TEXTS.formAria, locale)"
      @keydown="onKeydown"
      @submit.prevent="submit()"
    >
      <TaskFormFields
        v-model="form"
        :errors="fieldErrors"
        :suggestions="categorySuggestions"
        :tag-suggestions="tagSuggestions"
      />

      <!-- Ошибка без карты полей (сеть, 500) — общим текстом на форме. -->
      <p
        v-if="formError"
        role="alert"
        class="text-[13px] leading-[1.45] text-destructive"
      >
        {{ formError }}
      </p>

      <div
        class="flex justify-end gap-2"
      >
        <Button
          type="button"
          variant="ghost"
          :disabled="submitting"
          @click="emit('cancel')"
        >
          {{ resolveText(TEXTS.cancel, locale) }}
        </Button>
        <Button
          type="submit"
          :disabled="submitting"
          :aria-busy="submitting"
          class="min-w-28"
        >
          <PhCircleNotch
            v-if="submitting"
            :size="16"
            class="motion-safe:animate-spin"
          />
          {{ submitting ? resolveText(TEXTS.saving, locale) : resolveText(TEXTS.save, locale) }}
        </Button>
      </div>
    </form>
  </section>
</template>
