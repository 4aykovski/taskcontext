<script setup lang="ts">
import type { Note, Task } from '@/model'
import { PhPencil, PhTrash } from '@phosphor-icons/vue'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { resolveText } from '@/model'
import { growTextarea } from '@/modules/tasks/components/steps/fit-textarea-height'
import { isSubmitShortcut } from '@/modules/tasks/composables/keyboard'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { neighborAfterRemoval } from '@/modules/tasks/composables/neighbor'
import { withCreatedNote, withoutNote, withUpdatedNote } from '@/modules/tasks/composables/note-changes'
import { useTaskGateway } from '@/modules/tasks/composables/page-host'
import { errorText, fieldErrorTexts, OPERATION_FAILED_MESSAGE } from '@/modules/tasks/composables/task-errors'
import { formatNoteTime } from '@/shared/lib/dates'
import { isApplePlatform } from '@/shared/lib/platform'
import { Button } from '@/shared/ui/button'
import { showToast } from '@/shared/ui/toast'
import { TEXTS } from './notes-panel.texts'

const props = defineProps<{
  /** Документ задачи: лента читается из него. */
  task: Task
}>()

const emit = defineEmits<{
  /** Документ после применённой заметки: страница заменяет свой. */
  applied: [task: Task]
}>()

const locale = interfaceLocale()

/**
 * Вкладка «Заметки» (дизайн §2.4.3): лента записей хронологически — новые
 * снизу, при открытии прокручена вниз; поле «Новая заметка» закреплено
 * внизу, «Добавить» неактивна при пустом тексте, `Ctrl/⌘+Enter` добавляет.
 * «Изменить» и «Удалить» видны при наведении и фокусе; правка — textarea
 * внутри записи с «Сохранить»/«Отмена»; удаление ставит фокус на соседнюю
 * запись или в поле ввода. Ответы шлюза применяются к документу чистыми
 * функциями, `GET /tasks/{id}` после мутации не делается.
 */
const gateway = useTaskGateway()

/** Лента прокручивается внутри панели: ссылка на скролл-контейнер. */
const scrollElement = ref<HTMLElement | null>(null)

/** Поле новой заметки: фокус после добавления и после удаления последней. */
const composerElement = ref<HTMLTextAreaElement | null>(null)

/** Кнопки «Изменить» записей: цель фокуса после сохранения и удаления. */
const editButtons = ref<Record<string, HTMLButtonElement | null>>({})

/** Поля правки записей: автофокус при входе в режим. */
const editAreas = ref<Record<string, HTMLTextAreaElement | null>>({})

const text = ref('')
const composerError = ref<string | null>(null)

const editingId = ref<string | null>(null)
const editText = ref('')
const editError = ref<string | null>(null)

const pending = ref(false)

/** id только что созданной заметки: проявление `opacity` + сдвиг. */
const newNoteId = ref<string | null>(null)

const notes = computed(() => props.task.notes)

const canAdd = computed(() => text.value.trim() !== '' && !pending.value)

const canSaveEdit = computed(() => editText.value.trim() !== '' && !pending.value)

/** Подпись клавиш по платформе: «⌘+Enter» на Apple, иначе «Ctrl+Enter». */
const enterHint = computed(() => {
  if (typeof navigator === 'undefined')
    return 'Ctrl+Enter'

  return isApplePlatform(navigator.platform, navigator.userAgent) ? '⌘+Enter' : 'Ctrl+Enter'
})

/** Отличается ли время правки от времени создания: отметка «изменено». */
function isEdited(note: Note): boolean {
  return note.updated_at !== note.created_at
}

/** Ввод в поле (композер или правка): высота следует за текстом. */
function onTextareaInput(event: Event): void {
  growTextarea(event.target as HTMLTextAreaElement)
}

/** Прокручивает ленту вниз: новые записи появляются там же. */
async function scrollToBottom(): Promise<void> {
  await nextTick()

  const element = scrollElement.value

  if (element)
    element.scrollTop = element.scrollHeight
}

/** Фокус в поле новой заметки. */
function focusComposer(): void {
  composerElement.value?.focus()
}

defineExpose({ scrollToBottom, focusComposer })

onMounted(() => {
  void scrollToBottom()
})

// Смена задачи открывает ленту снизу — как и первый показ вкладки.
watch(() => props.task.id, () => {
  editingId.value = null
  void scrollToBottom()
})

/** Добавляет заметку: ответ дописывается в конец, поле очищается. */
async function submit(): Promise<void> {
  if (!canAdd.value)
    return

  const value = text.value.trim()

  pending.value = true
  composerError.value = null

  try {
    const note = await gateway.createNote(props.task.id, value)

    emit('applied', withCreatedNote(props.task, note))

    text.value = ''
    newNoteId.value = note.id

    await scrollToBottom()
    focusComposer()

    growTextarea(composerElement.value)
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

/** `Ctrl/⌘+Enter` в поле ввода добавляет; прочие сочетания не трогаются. */
function onComposerKeydown(event: KeyboardEvent): void {
  if (!isSubmitShortcut(event))
    return

  event.preventDefault()
  void submit()
}

/** Вход в правку записи: поле получает текст и каретку в конце. */
function startEdit(note: Note): void {
  editingId.value = note.id
  editText.value = note.text
  editError.value = null

  void nextTick(() => {
    const area = editAreas.value[note.id]

    if (!area)
      return

    area.focus()
    area.setSelectionRange(area.value.length, area.value.length)
    growTextarea(area)
  })
}

/** Выход из правки: фокус возвращается на кнопку «Изменить» записи. */
function endEdit(note: Note): void {
  editingId.value = null
  editError.value = null

  void nextTick(() => {
    editButtons.value[note.id]?.focus()
  })
}

/** Сохраняет правку: пустой и прежний текст выходят молча, без запроса. */
async function saveEdit(note: Note): Promise<void> {
  if (!canSaveEdit.value)
    return

  const value = editText.value.trim()

  if (value === note.text) {
    endEdit(note)

    return
  }

  pending.value = true
  editError.value = null

  try {
    const updated = await gateway.updateNote(props.task.id, note.id, value)

    emit('applied', withUpdatedNote(props.task, updated))

    endEdit(note)
  }
  catch (cause) {
    const fields = fieldErrorTexts(cause, interfaceLocale())

    if (fields?.text)
      editError.value = fields.text
    else
      showToast(errorText(cause, OPERATION_FAILED_MESSAGE, interfaceLocale()))
  }
  finally {
    pending.value = false
  }
}

/** `Esc` в правке: отмена без запроса, фокус на кнопке «Изменить». */
function cancelEdit(note: Note): void {
  endEdit(note)
}

/** Удаляет запись и уводит фокус на соседнюю или в поле ввода. */
async function remove(note: Note): Promise<void> {
  if (pending.value)
    return

  const next = neighborAfterRemoval(props.task.notes, note.id)

  pending.value = true

  try {
    await gateway.deleteNote(props.task.id, note.id)

    emit('applied', withoutNote(props.task, note.id))

    showToast(resolveText(TEXTS.deleted, locale))

    await nextTick()

    if (next)
      editButtons.value[next.id]?.focus()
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
    <!-- Лента: старые сверху, новые снизу. Прокручивается внутри панели,
         поле ввода остаётся закреплённым внизу. -->
    <div
      ref="scrollElement"
      class="min-h-0 flex-1 overflow-y-auto px-4 py-2"
    >
      <p
        v-if="notes.length === 0"
        class="py-2 text-sm leading-[1.6] text-fg-3"
      >
        {{ resolveText(TEXTS.empty, locale) }}
      </p>

      <ol
        v-else
        class="flex flex-col gap-1"
      >
        <li
          v-for="note in notes"
          :key="note.id"
          class="group rounded-md px-3 py-2"
          :class="note.id === newNoteId ? 'animate-note-rise' : ''"
          :data-note-id="note.id"
          @animationend="newNoteId = null"
        >
          <!-- Правка записи: textarea внутри записи, «Сохранить»/«Отмена». -->
          <form
            v-if="editingId === note.id"
            novalidate
            @submit.prevent="saveEdit(note)"
          >
            <textarea
              :ref="(element) => { editAreas[note.id] = element as HTMLTextAreaElement | null }"
              v-model="editText"
              rows="2"
              maxlength="5000"
              spellcheck="false"
              class="w-full resize-none overflow-hidden rounded-md border bg-surface-2 px-3 py-2 text-[15px] leading-[1.55] text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              :class="editError ? 'border-destructive' : 'border-border-ctrl'"
              :aria-label="resolveText(TEXTS.editTextAria, locale)"
              :aria-invalid="editError ? true : undefined"
              @input="onTextareaInput"
              @keydown.esc.prevent="cancelEdit(note)"
            />

            <p
              v-if="editError"
              class="mt-1 text-xs text-destructive"
              role="alert"
            >
              {{ editError }}
            </p>

            <div
              class="mt-2 flex items-center justify-end gap-2"
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                @click="cancelEdit(note)"
              >
                {{ resolveText(TEXTS.cancel, locale) }}
              </Button>
              <Button
                type="submit"
                size="sm"
                :disabled="!canSaveEdit"
              >
                {{ resolveText(TEXTS.save, locale) }}
              </Button>
            </div>
          </form>

          <!-- Режим чтения записи: текст, время и действия по hover/фокусу. -->
          <template
            v-else
          >
            <p
              class="whitespace-pre-wrap text-[15px] leading-[1.55] break-words"
            >
              {{ note.text }}
            </p>

            <div
              class="mt-1 flex items-center justify-between gap-2"
            >
              <time
                :datetime="note.created_at"
                class="text-xs leading-none text-fg-3"
              >{{ formatNoteTime(note.created_at, locale) }}<span
                v-if="isEdited(note)"
              > · {{ resolveText(TEXTS.editedMark, locale) }}</span>
              </time>

              <div
                class="flex gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100"
              >
                <button
                  :ref="(element) => { editButtons[note.id] = element as HTMLButtonElement | null }"
                  type="button"
                  class="inline-flex size-8 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg-2 max-md:size-11"
                  :aria-label="resolveText(TEXTS.editAria, locale)"
                  @click="startEdit(note)"
                >
                  <PhPencil
                    :size="16"
                  />
                </button>
                <button
                  type="button"
                  class="inline-flex size-8 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-2 hover:text-destructive max-md:size-11"
                  :aria-label="resolveText(TEXTS.removeAria, locale)"
                  @click="remove(note)"
                >
                  <PhTrash
                    :size="16"
                  />
                </button>
              </div>
            </div>
          </template>
        </li>
      </ol>
    </div>

    <!-- Композер закреплён внизу вкладки: видимая подпись, автовысота,
         «Добавить» неактивна при пустом тексте, `Ctrl/⌘+Enter`. -->
    <form
      class="border-t border-border px-4 py-3"
      novalidate
      @submit.prevent="submit"
    >
      <label
        for="note-text"
        class="mb-1.5 block text-[13px] font-medium text-fg-2"
      >
        {{ resolveText(TEXTS.composerLabel, locale) }}
      </label>

      <textarea
        id="note-text"
        ref="composerElement"
        v-model="text"
        rows="2"
        maxlength="5000"
        :placeholder="resolveText(TEXTS.composerPlaceholder, locale)"
        spellcheck="false"
        class="w-full resize-none overflow-hidden rounded-md border bg-surface-2 px-3 py-2 text-sm text-fg placeholder:text-fg-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        :class="composerError ? 'border-destructive' : 'border-border-ctrl'"
        :aria-invalid="composerError ? true : undefined"
        aria-describedby="note-hint note-error"
        @input="onTextareaInput"
        @keydown="onComposerKeydown"
      />

      <p
        v-if="composerError"
        id="note-error"
        class="mt-1 text-xs text-destructive"
        role="alert"
      >
        {{ composerError }}
      </p>

      <div
        class="mt-2 flex items-center justify-between gap-2"
      >
        <span
          id="note-hint"
          class="text-xs text-fg-3"
        >{{ enterHint }}</span>
        <Button
          type="submit"
          size="sm"
          :disabled="!canAdd"
        >
          {{ resolveText(TEXTS.add, locale) }}
        </Button>
      </div>
    </form>
  </div>
</template>
