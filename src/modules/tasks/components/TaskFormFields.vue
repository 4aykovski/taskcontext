<script setup lang="ts">
import type { TaskFormValues } from '@/modules/tasks/composables/create-request'
import { LIMITS, resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { cn } from '@/shared/lib/utils'
import Input from '@/shared/ui/input/Input.vue'
import Textarea from '@/shared/ui/textarea/Textarea.vue'
import CategoryInput from './CategoryInput.vue'
import DateInput from './DateInput.vue'
import FormField from './FormField.vue'
import TagInput from './TagInput.vue'
import { TEXTS } from './task-form-fields.texts'

const props = defineProps<{
  /** Тексты нарушенных правил полей по именам полей. */
  errors?: Record<string, string>
  /** Существующие категории для подсказок. */
  suggestions?: string[]
  /** Существующие теги для подсказок под полем. */
  tagSuggestions?: string[]
}>()

const emit = defineEmits<{
  /** Enter в «Названии» — отправка формы (страница новой задачи). */
  titleEnter: []
  /** Нажатие клавиши в «Фокусе»: страница вешает Ctrl/⌘+Enter. */
  focusKeydown: [event: KeyboardEvent]
}>()

/**
 * Поля форм задач (дизайн §2.4.1 и §2.5): Название, Фокус (цель),
 * Категория и Дедлайн в одной строке, Теги. Один шаблон для «Новой
 * задачи» и правки деталей; значения передаются объектом `v-model`,
 * ошибки правил — картой по именам полей, подсказки категории — списком.
 */
const locale = interfaceLocale()

const values = defineModel<TaskFormValues>({ required: true })

/** Подложка полей из дизайна §1.3: фон --surface-2. */
const fieldClass = 'bg-surface-2 dark:bg-surface-2'
</script>

<template>
  <FormField
    id="task-title"
    :label="resolveText(TEXTS.title, locale)"
    required
    :error="props.errors?.title"
  >
    <template
      #default="{ invalid, describedBy }"
    >
      <Input
        id="task-title"
        v-model="values.title"
        type="text"
        autocomplete="off"
        spellcheck="false"
        :maxlength="LIMITS.title"
        :class="fieldClass"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        @keydown.enter.prevent="emit('titleEnter')"
      />
    </template>
  </FormField>

  <FormField
    id="task-focus"
    :label="resolveText(TEXTS.focus, locale)"
    :error="props.errors?.focus"
  >
    <template
      #default="{ invalid, describedBy }"
    >
      <Textarea
        id="task-focus"
        v-model="values.focus"
        :maxlength="LIMITS.focus"
        spellcheck="false"
        :placeholder="resolveText(TEXTS.focusPlaceholder, locale)"
        :class="cn(fieldClass, 'min-h-24')"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy"
        @keydown="emit('focusKeydown', $event)"
      />
    </template>
  </FormField>

  <!-- Категория и дедлайн — в одной строке, на мобильных тоже. -->
  <div
    class="grid grid-cols-2 gap-4"
  >
    <CategoryInput
      id="task-category"
      v-model="values.category"
      class="min-w-0"
      :error="props.errors?.category"
      :suggestions="props.suggestions"
    />
    <DateInput
      id="task-deadline"
      v-model="values.deadline"
      class="min-w-0"
      :error="props.errors?.deadline"
    />
  </div>

  <FormField
    id="task-tags"
    :label="resolveText(TEXTS.tags, locale)"
    :error="props.errors?.tags"
  >
    <template
      #default="{ invalid, describedBy }"
    >
      <TagInput
        v-model="values.tags"
        input-id="task-tags"
        :invalid="invalid"
        :error-id="describedBy"
        :suggestions="props.tagSuggestions"
      />
    </template>
  </FormField>
</template>
