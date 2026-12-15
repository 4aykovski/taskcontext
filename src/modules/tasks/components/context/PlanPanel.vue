<script setup lang="ts">
import type { PlanItem, Task } from '@/model'
import { PhPencil, PhX } from '@phosphor-icons/vue'
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { resolveText } from '@/model'
import { growTextarea } from '@/modules/tasks/components/steps/fit-textarea-height'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { useTaskGateway } from '@/modules/tasks/composables/page-host'
import { withCreatedPlanItem, withoutPlanItem, withUpdatedPlanItem } from '@/modules/tasks/composables/plan-changes'
import { errorText, fieldErrorTexts, isNotFoundError, OPERATION_FAILED_MESSAGE } from '@/modules/tasks/composables/task-errors'
import { createPlanAutosave } from '@/modules/tasks/composables/use-plan-autosave'
import { Button } from '@/shared/ui/button'
import { showToast } from '@/shared/ui/toast'
import { itemAria, removeItemAria, TEXTS } from './plan-panel.texts'

const props = defineProps<{
  /** Документ задачи: план читается из него. */
  task: Task
}>()

const emit = defineEmits<{
  /** Документ после применённого изменения плана: страница заменяет свой. */
  applied: [task: Task]
}>()

const locale = interfaceLocale()

/**
 * Вкладка «План» (дизайн §2.4.3): режим чтения — нумерованный список с
 * карандашом, режим правки — поля с авторостом, удаление у пункта, «Новый
 * пункт» и «Готово». Изменения сохраняются по мере ввода с задержкой 800 мс;
 * «Готово» только выходит из режима. Правило пустого пункта: пустой текст
 * не отправляется — «Новый пункт» игнорирует Enter, а очищенный пункт
 * удаляется при Enter/уходе из поля. Ответы шлюза применяются к документу
 * чистыми функциями, `GET /tasks/{id}` после мутации не делается.
 */
const gateway = useTaskGateway()

const editing = ref(false)

/** Черновики пунктов: набранный текст не перебивается пришедшим документом. */
const drafts = reactive<Record<string, string>>({})

/** Ошибки полей пунктов от `422`. */
const itemErrors = reactive<Record<string, string>>({})

const newItemText = ref('')

const newItemError = ref<string | null>(null)

const creating = ref(false)

const deleting = ref(false)

/** Карандаш: фокус возвращается на него после «Готово». */
const pencilElement = ref<HTMLButtonElement | null>(null)

/** Поле «Новый пункт»: фокус после добавления и удаления. */
const newItemElement = ref<HTMLInputElement | null>(null)

/** Поля пунктов: фокус и автовысота. */
const itemElements = reactive<Record<string, HTMLTextAreaElement | null>>({})

/**
 * Автосохранение пунктов: дебаунс на инжектируемых часах, один запрос на
 * пункт. ответ применяется к странице чистой функцией.
 */
const autosave = createPlanAutosave({
  save: (itemId, text) => gateway.updatePlanItem(props.task.id, itemId, text),
  onSaved: (item) => {
    delete itemErrors[item.id]
    emit('applied', withUpdatedPlanItem(props.task, item))
  },
  onError: (itemId, cause) => {
    const fields = fieldErrorTexts(cause, interfaceLocale())

    if (fields?.text) {
      itemErrors[itemId] = fields.text

      return
    }

    showToast(errorText(cause, OPERATION_FAILED_MESSAGE, interfaceLocale()))
  },
})

onBeforeUnmount(() => {
  // Последние нажатия уходят и при уходе с маршрута; снимаем таймеры.
  void autosave.flush()
  autosave.dispose()
})

// Смена задачи сбрасывает режим: черновики принадлежат прежнему документу.
watch(() => props.task.id, () => {
  editing.value = false
  newItemText.value = ''
  newItemError.value = null

  for (const id of Object.keys(drafts)) delete drafts[id]

  for (const id of Object.keys(itemErrors)) delete itemErrors[id]
})

/** Текст пункта в правке: черновик, пока пользователь его не переписал. */
function draftOf(item: PlanItem): string {
  return drafts[item.id] ?? item.text
}

/** Вход в правку: черновики заполняются документом, фокус — «Новый пункт». */
function enterEdit(): void {
  editing.value = true
  newItemError.value = null

  for (const item of props.task.plan) {
    drafts[item.id] = item.text
    delete itemErrors[item.id]
  }

  void nextTick(() => {
    newItemElement.value?.focus()

    for (const element of Object.values(itemElements))
      growTextarea(element)
  })
}

/** «Готово» выходит из режима; неотправленные нажатия смываются. */
async function finishEdit(): Promise<void> {
  editing.value = false

  await nextTick()
  pencilElement.value?.focus()

  await autosave.flush()
}

/** `Esc` в режиме правки — тот же выход, что «Готово» (дизайн §2.4.4). */
function onEscape(event: KeyboardEvent): void {
  if (!editing.value)
    return

  event.preventDefault()
  void finishEdit()
}

/** Ввод в поле пункта: черновик, автовысота и отложенное сохранение. */
function onItemInput(item: PlanItem, event: Event): void {
  const element = event.target as HTMLTextAreaElement

  drafts[item.id] = element.value

  growTextarea(element)

  const value = element.value.trim()

  // Пустой пункт ничего не меняет, прежний текст — no-op.
  if (value === '' || value === item.text) {
    autosave.discard(item.id)

    return
  }

  autosave.schedule(item.id, value)
}

/** `Enter` внутри пункта завершает правку; `Shift+Enter` оставляет перенос. */
function onItemKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Enter' || event.shiftKey)
    return

  event.preventDefault()

  ;(event.target as HTMLTextAreaElement).blur()
}

/**
 * Уход из поля пункта: пустой текст удаляет пункт (правило пустого
 * пункта), изменённый — отправляется сразу, прежний — забывается.
 */
function onItemBlur(item: PlanItem): void {
  const value = draftOf(item).trim()

  drafts[item.id] = value

  if (value === '') {
    void removeItem(item)

    return
  }

  if (value === item.text) {
    autosave.discard(item.id)

    return
  }

  void autosave.flushItem(item.id)
}

/** Добавляет пункт из «Нового пункта»; пустой ввод ничего не делает. */
async function addItem(): Promise<void> {
  const text = newItemText.value.trim()

  if (text === '' || creating.value)
    return

  creating.value = true
  newItemError.value = null

  try {
    const item = await gateway.createPlanItem(props.task.id, text)

    drafts[item.id] = item.text

    emit('applied', withCreatedPlanItem(props.task, item))

    newItemText.value = ''

    await nextTick()
    newItemElement.value?.focus()
  }
  catch (cause) {
    const fields = fieldErrorTexts(cause, interfaceLocale())

    if (fields?.text)
      newItemError.value = fields.text
    else
      showToast(errorText(cause, OPERATION_FAILED_MESSAGE, interfaceLocale()))
  }
  finally {
    creating.value = false
  }
}

/**
 * Удаляет пункт local-first: очищенный или удалённый пункт исчезает из
 * документа сразу, запрос уходит следом, а неудача возвращает прежний
 * документ с тостом. Пункт, которого больше нет в документе, остаётся убранным.
 */
async function removeItem(item: PlanItem): Promise<void> {
  if (deleting.value)
    return

  deleting.value = true
  autosave.discard(item.id)

  const previous = props.task

  delete drafts[item.id]
  delete itemErrors[item.id]
  delete itemElements[item.id]

  emit('applied', withoutPlanItem(previous, item.id))

  await nextTick()
  newItemElement.value?.focus()

  try {
    await gateway.deletePlanItem(previous.id, item.id)
  }
  catch (cause) {
    // Пункт уже исчез из документа — локально его всё равно убираем.
    if (!isNotFoundError(cause)) {
      emit('applied', previous)

      showToast(errorText(cause, OPERATION_FAILED_MESSAGE, interfaceLocale()))
    }
  }
  finally {
    deleting.value = false
  }
}
</script>

<template>
  <div
    class="flex min-h-0 flex-1 flex-col"
    @keydown.esc="onEscape"
  >
    <div
      class="flex items-center justify-between gap-2 px-4 pt-2"
    >
      <h2
        class="text-base font-semibold leading-[1.4]"
      >
        {{ resolveText(TEXTS.heading, locale) }}
      </h2>

      <button
        v-if="!editing"
        ref="pencilElement"
        type="button"
        class="inline-flex size-8 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg-2 max-md:size-11"
        :aria-label="resolveText(TEXTS.editAria, locale)"
        @click="enterEdit"
      >
        <PhPencil
          :size="16"
        />
      </button>

      <Button
        v-else
        type="button"
        size="sm"
        @click="finishEdit"
      >
        {{ resolveText(TEXTS.done, locale) }}
      </Button>
    </div>

    <div
      class="min-h-0 flex-1 overflow-y-auto px-4 py-2"
    >
      <!-- Режим чтения: нумерованный список. -->
      <template
        v-if="!editing"
      >
        <p
          v-if="props.task.plan.length === 0"
          class="py-2 text-sm leading-[1.6] text-fg-3"
        >
          {{ resolveText(TEXTS.empty, locale) }}
        </p>

        <ol
          v-else
          class="grid gap-0.5"
        >
          <li
            v-for="(item, index) in props.task.plan"
            :key="item.id"
            class="flex items-start gap-2.5 rounded-md px-2 py-1 text-[15px] leading-[1.5]"
            :data-plan-item-id="item.id"
          >
            <span
              class="w-5 shrink-0 text-right text-[13px] text-fg-3 tabular-nums"
              aria-hidden="true"
            >{{ index + 1 }}</span>
            <span
              class="min-w-0 flex-1 whitespace-pre-wrap break-words"
            >{{ item.text }}</span>
          </li>
        </ol>
      </template>

      <!-- Режим правки: поля с авторостом, удаление, «Новый пункт». -->
      <template
        v-else
      >
        <ol
          class="grid gap-1"
        >
          <li
            v-for="(item, index) in props.task.plan"
            :key="item.id"
            class="flex items-start gap-2"
            :data-plan-item-id="item.id"
          >
            <span
              class="w-5 shrink-0 pt-2 text-right text-[13px] text-fg-3 tabular-nums"
              aria-hidden="true"
            >{{ index + 1 }}</span>

            <div
              class="min-w-0 flex-1"
            >
              <textarea
                :ref="(element) => { itemElements[item.id] = element as HTMLTextAreaElement | null }"
                :value="draftOf(item)"
                rows="1"
                maxlength="500"
                spellcheck="false"
                class="w-full resize-none overflow-hidden rounded-md border bg-surface-2 px-2 py-1 text-[15px] leading-[1.5] text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                :class="itemErrors[item.id] ? 'border-destructive' : 'border-border-ctrl'"
                :aria-label="itemAria(index + 1, locale)"
                :aria-invalid="itemErrors[item.id] ? true : undefined"
                @input="onItemInput(item, $event)"
                @blur="onItemBlur(item)"
                @keydown="onItemKeydown"
              />

              <p
                v-if="itemErrors[item.id]"
                class="mt-1 text-xs text-destructive"
                role="alert"
              >
                {{ itemErrors[item.id] }}
              </p>
            </div>

            <button
              type="button"
              class="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-2 hover:text-destructive max-md:size-11"
              :aria-label="removeItemAria(index + 1, locale)"
              @mousedown.prevent
              @click="removeItem(item)"
            >
              <PhX
                :size="16"
              />
            </button>
          </li>
        </ol>

        <div
          class="mt-2 grid gap-1.5"
        >
          <label
            for="plan-new"
            class="text-[13px] font-medium text-fg-2"
          >
            {{ resolveText(TEXTS.newItem, locale) }}
          </label>

          <input
            id="plan-new"
            ref="newItemElement"
            v-model="newItemText"
            type="text"
            maxlength="500"
            autocomplete="off"
            spellcheck="false"
            class="min-h-8 w-full rounded-md border bg-surface-2 px-2 py-1 text-[15px] leading-[1.5] text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            :class="newItemError ? 'border-destructive' : 'border-border-ctrl'"
            :aria-invalid="newItemError ? true : undefined"
            aria-describedby="plan-new-hint"
            @keydown.enter.prevent="addItem"
          >

          <p
            v-if="newItemError"
            class="text-xs text-destructive"
            role="alert"
          >
            {{ newItemError }}
          </p>

          <p
            id="plan-new-hint"
            class="text-xs text-fg-3"
          >
            {{ resolveText(TEXTS.newHint, locale) }}
          </p>
        </div>
      </template>
    </div>
  </div>
</template>
