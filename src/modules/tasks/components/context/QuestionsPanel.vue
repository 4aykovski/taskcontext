<script setup lang="ts">
import type { Question, Task } from '@/model'
import { PhCaretRight, PhCheck, PhTrash } from '@phosphor-icons/vue'
import { computed, nextTick, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { neighborAfterRemoval } from '@/modules/tasks/composables/neighbor'
import { useTaskGateway } from '@/modules/tasks/composables/page-host'
import { openQuestionCount, withCreatedQuestion, withoutQuestion, withQuestion } from '@/modules/tasks/composables/question-changes'
import { errorText, fieldErrorTexts, OPERATION_FAILED_MESSAGE } from '@/modules/tasks/composables/task-errors'
import { formatTimestamp } from '@/shared/lib/dates'
import { Button } from '@/shared/ui/button'
import { showToast } from '@/shared/ui/toast'
import { resolvedGroup, resolvedLabel, TEXTS } from './questions-panel.texts'

const props = defineProps<{
  /** Документ задачи: вопросы читаются из него. */
  task: Task
}>()

const emit = defineEmits<{
  /** Документ после применённой операции: страница заменяет свой. */
  applied: [task: Task]
}>()

const locale = interfaceLocale()

/**
 * Вкладка «Вопросы» (дизайн §2.4.3): открытые вопросы списком, решённые —
 * свёрнутые «Решённые (N)» с подписью «решено <дата>». Кружок переключает
 * состояние: пустой — открыт, заполненный с галочкой — решён. Форма нового
 * вопроса стоит над списком, `Enter` добавляет, «Добавить» неактивна при
 * пустом тексте. Удаление — корзина на hover/focus. Фокус: после «решено» —
 * в поле нового вопроса, после возврата — на кружок вопроса, после удаления
 * — на соседний вопрос или в поле. Ответы шлюза применяются к документу
 * чистыми функциями, `GET /tasks/{id}` после мутации не делается.
 */
const gateway = useTaskGateway()

/** Поле нового вопроса: фокус после добавления и после «решено». */
const composerElement = ref<HTMLInputElement | null>(null)

/** Кружки вопросов: цель фокуса после возврата и удаления. */
const toggleButtons = ref<Record<string, HTMLButtonElement | null>>({})

const text = ref('')
const composerError = ref<string | null>(null)
const pending = ref(false)

const openQuestions = computed(() => props.task.questions.filter(question => !question.resolved))

const resolvedQuestions = computed(() => props.task.questions.filter(question => question.resolved))

const canAdd = computed(() => text.value.trim() !== '' && !pending.value)

/** Счётчик открытых для подписи заголовка — тот же, что у вкладки. */
const openCount = computed(() => openQuestionCount(props.task))

/** Подпись «решено 12 дек»: решённый вопрос всегда несёт resolved_at. */
function resolvedLine(question: Question): string {
  return resolvedLabel(question.resolved_at ? formatTimestamp(question.resolved_at, locale) : null, locale)
}

/** Фокус в поле нового вопроса. */
function focusComposer(): void {
  composerElement.value?.focus()
}

/** Фокус на кружок вопроса; после перерисовки списка — по id. */
async function focusQuestion(questionID: string): Promise<void> {
  await nextTick()

  toggleButtons.value[questionID]?.focus()
}

/** Добавляет вопрос: ответ дописывается в конец открытого списка. */
async function submit(): Promise<void> {
  if (!canAdd.value)
    return

  const value = text.value.trim()

  pending.value = true
  composerError.value = null

  try {
    const question = await gateway.createQuestion(props.task.id, value)

    emit('applied', withCreatedQuestion(props.task, question))

    text.value = ''

    focusComposer()
  }
  catch (cause) {
    const fields = fieldErrorTexts(cause, interfaceLocale())

    if (fields?.text)
      composerError.value = fields.text
    else
      showToast(errorText(cause, OPERATION_FAILED_MESSAGE, interfaceLocale()))
  }
  finally {
    pending.value = false
  }
}

/** Переключает состояние вопроса: открытый решается, решённый возвращается. */
async function toggle(question: Question): Promise<void> {
  if (pending.value)
    return

  pending.value = true

  try {
    const updated = question.resolved
      ? await gateway.reopenQuestion(props.task.id, question.id)
      : await gateway.resolveQuestion(props.task.id, question.id)

    emit('applied', withQuestion(props.task, updated))

    if (updated.resolved)
      focusComposer()
    else
      await focusQuestion(question.id)
  }
  catch (cause) {
    showToast(errorText(cause, OPERATION_FAILED_MESSAGE, interfaceLocale()))
  }
  finally {
    pending.value = false
  }
}

/** Удаляет вопрос и уводит фокус на соседа по массиву или в поле ввода. */
async function remove(question: Question): Promise<void> {
  if (pending.value)
    return

  // Сосед — только из открытых: решённые лежат в свёрнутом блоке, и
  // фокус на них был бы невидимым. Удаление решённого уводит в форму.
  const neighbor = neighborAfterRemoval(openQuestions.value, question.id)

  pending.value = true

  try {
    await gateway.deleteQuestion(props.task.id, question.id)

    emit('applied', withoutQuestion(props.task, question.id))

    if (neighbor)
      await focusQuestion(neighbor.id)
    else
      focusComposer()
  }
  catch (cause) {
    showToast(errorText(cause, OPERATION_FAILED_MESSAGE, interfaceLocale()))
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <div
    class="flex min-h-0 flex-1 flex-col"
  >
    <div
      class="min-h-0 flex-1 overflow-y-auto px-4 py-2"
    >
      <div
        class="flex flex-col gap-3"
      >
        <!-- Форма нового вопроса: `Enter` отправляет, «Добавить» неактивна
             при пустом тексте. -->
        <form
          novalidate
          @submit.prevent="submit"
        >
          <label
            for="question-text"
            class="mb-1.5 block text-[13px] font-medium text-fg-2"
          >
            {{ resolveText(TEXTS.composerLabel, locale) }}
          </label>

          <div
            class="flex items-center gap-2"
          >
            <input
              id="question-text"
              ref="composerElement"
              v-model="text"
              type="text"
              maxlength="500"
              autocomplete="off"
              spellcheck="false"
              :placeholder="resolveText(TEXTS.composerPlaceholder, locale)"
              class="min-w-0 flex-1 rounded-md border bg-surface-2 px-3 py-1.5 text-sm text-fg placeholder:text-fg-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              :class="composerError ? 'border-destructive' : 'border-border-ctrl'"
              :aria-invalid="composerError ? true : undefined"
              aria-describedby="question-hint question-error"
            >

            <Button
              type="submit"
              size="sm"
              :disabled="!canAdd"
            >
              {{ resolveText(TEXTS.add, locale) }}
            </Button>
          </div>

          <p
            v-if="composerError"
            id="question-error"
            class="mt-1 text-xs text-destructive"
            role="alert"
          >
            {{ composerError }}
          </p>

          <p
            id="question-hint"
            class="mt-1 text-xs text-fg-3"
          >
            {{ resolveText(TEXTS.composerHint, locale) }}
          </p>
        </form>

        <!-- Открытые вопросы: пустой кружок, текст, удаление на hover/focus. -->
        <p
          v-if="openCount === 0"
          class="py-2 text-sm leading-[1.6] text-fg-3"
        >
          {{ resolveText(TEXTS.empty, locale) }}
        </p>

        <ul
          v-else
          class="flex flex-col gap-0.5"
        >
          <li
            v-for="question in openQuestions"
            :key="question.id"
            class="group flex min-h-9 items-center gap-2.5 rounded-md px-0.5 py-0.5"
            :data-question-id="question.id"
          >
            <button
              :ref="(element) => { toggleButtons[question.id] = element as HTMLButtonElement | null }"
              type="button"
              class="group/toggle flex size-8 shrink-0 items-center justify-center rounded-full max-md:size-11"
              aria-pressed="false"
              :aria-label="resolveText(TEXTS.resolveAria, locale)"
              @click="toggle(question)"
            >
              <span
                aria-hidden="true"
                class="flex size-5 items-center justify-center rounded-full border transition-[transform,border-color,background-color] duration-150 group-hover/toggle:scale-105 group-hover/toggle:border-primary motion-reduce:transition-none motion-reduce:group-hover/toggle:scale-100"
                :class="question.resolved ? 'border-primary bg-primary text-on-accent' : 'border-border-ctrl bg-transparent'"
              >
                <PhCheck
                  v-if="question.resolved"
                  :size="13"
                  weight="bold"
                />
              </span>
            </button>

            <span
              class="min-w-0 flex-1 text-[15px] leading-[1.5] break-words"
              :class="question.resolved ? 'text-fg-3' : ''"
            >{{ question.text }}</span>

            <span
              v-if="question.resolved"
              class="shrink-0 text-xs whitespace-nowrap text-fg-3"
            >{{ resolvedLine(question) }}</span>

            <button
              type="button"
              class="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-3 opacity-0 transition-[color,opacity] duration-150 hover:bg-surface-2 hover:text-destructive group-hover:opacity-100 group-focus-within:opacity-100 max-md:size-11 max-md:opacity-100"
              :aria-label="resolveText(TEXTS.removeAria, locale)"
              @click="remove(question)"
            >
              <PhTrash
                :size="16"
              />
            </button>
          </li>
        </ul>

        <!-- Решённые: свёрнутая группа с шевроном, строки те же. -->
        <details
          v-if="resolvedQuestions.length > 0"
          class="group/details text-sm"
        >
          <summary
            class="flex min-h-8 cursor-pointer list-none items-center gap-2 rounded-md px-2 text-fg-2 [&::-webkit-details-marker]:hidden"
          >
            <PhCaretRight
              :size="16"
              class="shrink-0 text-fg-3 transition-transform duration-150 group-open/details:rotate-90 motion-reduce:transition-none"
            />
            {{ resolvedGroup(resolvedQuestions.length, locale) }}
          </summary>

          <ul
            class="mt-1 flex flex-col gap-0.5"
          >
            <li
              v-for="question in resolvedQuestions"
              :key="question.id"
              class="group flex min-h-9 items-center gap-2.5 rounded-md px-0.5 py-0.5"
              :data-question-id="question.id"
            >
              <button
                :ref="(element) => { toggleButtons[question.id] = element as HTMLButtonElement | null }"
                type="button"
                class="group/toggle flex size-8 shrink-0 items-center justify-center rounded-full max-md:size-11"
                aria-pressed="true"
                :aria-label="resolveText(TEXTS.reopenAria, locale)"
                @click="toggle(question)"
              >
                <span
                  aria-hidden="true"
                  class="flex size-5 items-center justify-center rounded-full border border-primary bg-primary text-on-accent transition-transform duration-150 group-hover/toggle:scale-105 motion-reduce:transition-none motion-reduce:group-hover/toggle:scale-100"
                >
                  <PhCheck
                    :size="13"
                    weight="bold"
                  />
                </span>
              </button>

              <span
                class="min-w-0 flex-1 text-[15px] leading-[1.5] break-words text-fg-3"
              >{{ question.text }}</span>

              <span
                class="shrink-0 text-xs whitespace-nowrap text-fg-3"
              >{{ resolvedLine(question) }}</span>

              <button
                type="button"
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-3 opacity-0 transition-[color,opacity] duration-150 hover:bg-surface-2 hover:text-destructive group-hover:opacity-100 group-focus-within:opacity-100 max-md:size-11 max-md:opacity-100"
                :aria-label="resolveText(TEXTS.removeAria, locale)"
                @click="remove(question)"
              >
                <PhTrash
                  :size="16"
                />
              </button>
            </li>
          </ul>
        </details>
      </div>
    </div>
  </div>
</template>
