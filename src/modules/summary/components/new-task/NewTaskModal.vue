<script setup lang="ts">
import type { Task } from '@/model'
import type { TaskFormValues } from '@/modules/tasks/composables/create-request'
import { PhCircleNotch } from '@phosphor-icons/vue'
import { DialogContent, DialogDescription, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { nextTick, ref } from 'vue'
import { ValidationError } from '@/model'
import { TaskFormFields } from '@/modules/tasks/components'
import { buildCreateRequest } from '@/modules/tasks/composables/create-request'
import { errorText, fieldErrorTexts } from '@/modules/tasks/composables/task-errors'
import Button from '@/shared/ui/button/Button.vue'
import { showToast } from '@/shared/ui/toast'
import { useFormSuggestions } from '../../composables/use-form-suggestions'
import { useSummaryHost } from '../../host'
import { usePortalTarget } from '../portal-target'

/**
 * Окно «Новая задача» (дизайн §2.5, тикет #14): reka-ui Dialog с порталом
 * в контейнер вида; поля веб-формы `TaskFormFields` — название*, фокус,
 * категория и дедлайн, теги — с подсказками из фасетов. Фокус при открытии
 * — в названии, `Enter` в названии создаёт, `Esc` — отмена. Создание —
 * `createTask` c `buildCreateRequest`; `ValidationError` — карта полей
 * под полями; успех — закрыть и открыть задачу через навигатор.
 */
const emit = defineEmits<{
  /** Задача создана: окно закрывается, навигатор открывает вид задачи. */
  created: [task: Task]
}>()

const host = useSummaryHost()
const { categorySuggestions, tagSuggestions } = useFormSuggestions(host.gateway)

const open = defineModel<boolean>('open', { required: true })

/** Значения формы; при открытии — пустые. */
const values = ref<TaskFormValues>({ title: '', focus: '', category: '', tags: [], deadline: '' })

/** Карта ошибок валидации по именам полей; null — ошибок нет. */
const errors = ref<Record<string, string> | null>(null)

/** Создание в полёте: кнопка «Создать» крутит индикатор (§3.1). */
const submitting = ref(false)

/** Портал окна — в контейнер вида: стили области действуют. */
const portalTarget = usePortalTarget()

/** Открытие: форма пустая, без ошибок, фокус в названии (§2.5). */
function onOpenChange(next: boolean): void {
  open.value = next
  if (next) {
    values.value = { title: '', focus: '', category: '', tags: [], deadline: '' }
    errors.value = null
    submitting.value = false
    void nextTick(() => document.getElementById('task-title')?.focus())
  }
}

async function create(): Promise<void> {
  if (submitting.value)
    return

  submitting.value = true
  errors.value = null
  try {
    const task = await host.gateway.createTask(buildCreateRequest(values.value))
    open.value = false
    // Вид задачи #13 сам ставит фокус в строку первого шага.
    host.navigator.openTask(task.id)
    emit('created', task)
  }
  catch (cause) {
    if (cause instanceof ValidationError) {
      errors.value = fieldErrorTexts(cause, host.locale())
    }
    else {
      // Ошибка записи (нарушенный файл, диск) — не карта полей: показываем
      // причину тостом, окно остаётся открытым.
      showToast(errorText(cause, 'Не удалось создать задачу', host.locale()))
    }
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <DialogRoot
    :open="open"
    @update:open="onOpenChange"
  >
    <DialogPortal
      :to="portalTarget"
    >
      <DialogContent
        class="fixed top-[50%] left-[50%] z-50 grid w-full max-w-[640px] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-xl border border-border bg-background p-6 shadow-lg duration-200 max-h-[calc(100%-4rem)] overflow-y-auto data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
      >
        <DialogTitle
          class="text-xl leading-[1.3] font-semibold text-foreground"
        >
          Новая задача
        </DialogTitle>
        <DialogDescription
          class="sr-only"
        >
          Создайте задачу: название, фокус, категория, дедлайн и теги
        </DialogDescription>

        <TaskFormFields
          v-model="values"
          :errors="errors ?? undefined"
          :suggestions="categorySuggestions"
          :tag-suggestions="tagSuggestions"
          @title-enter="create()"
        />

        <div
          class="flex items-center justify-end gap-2"
        >
          <Button
            variant="outline"
            @click="open = false"
          >
            Отмена
          </Button>
          <Button
            :disabled="submitting"
            :aria-busy="submitting || undefined"
            @click="create()"
          >
            <PhCircleNotch
              v-if="submitting"
              aria-hidden="true"
              class="size-4 animate-spin"
            />
            {{ submitting ? 'Создание…' : 'Создать' }}
          </Button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
