<script setup lang="ts">
import { PhX } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { LIMITS, resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { filterSuggestions } from '@/modules/tasks/composables/suggestion-filter'
import { tryAddTag } from '@/modules/tasks/composables/tags'
import { removeTagAria, TEXTS } from './tag-input.texts'

const props = defineProps<{
  /** Id поля ввода внутри чип-инпута: для подписи и `aria-describedby`. */
  inputId?: string
  invalid?: boolean
  /** Id текста ошибки под полем: цель `aria-describedby`. */
  errorId?: string
  /** Существующие теги — подсказки под полем. */
  suggestions?: string[]
}>()

const locale = interfaceLocale()

/** Теги задачи: чипы с удалением и поле ввода нового тега. */
const tags = defineModel<string[]>({ required: true })

const draft = ref('')

/** Существующие теги, которых ещё нет у задачи: чипы-подсказки под полем. */
const availableSuggestions = computed(() => {
  return filterSuggestions('', props.suggestions ?? []).filter(tag => !tags.value.includes(tag))
})

/** Добавить тег из подсказки по тем же правилам, что и ввод. */
function addSuggestion(tag: string) {
  const next = tryAddTag(tags.value, tag)
  if (next)
    tags.value = next
}

/**
 * Разбирает черновик на теги (черновик может прийти с запятой — вставка) и
 * добавляет по правилам: пустое, дубликаты и всё сверх лимита отбрасываются.
 */
function addDraft() {
  for (const part of draft.value.split(',')) {
    const next = tryAddTag(tags.value, part)
    if (next)
      tags.value = next
  }
  draft.value = ''
}

/**
 * Хоткеи поля тегов (дизайн §3.5): `Enter` и запятая добавляют тег и не
 * отправляют форму; `Backspace` в пустом поле удаляет последний тег.
 */
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault()
    addDraft()

    return
  }

  if (event.key === 'Backspace' && draft.value === '') {
    event.preventDefault()
    tags.value = tags.value.slice(0, -1)
  }
}
</script>

<template>
  <!--
    Чип-инпут тегов (дизайн §2.5): подложка поля --surface-2, граница
    --border-ctrl; чипы — круглые, удаление — иконкой. Ниже — подсказки
    из существующих тегов, которых у задачи ещё нет: клик добавляет чип.
  -->
  <div
    class="grid gap-1.5"
  >
    <div
      class="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-border-ctrl bg-surface-2 px-2 py-1 aria-invalid:border-destructive"
      :aria-invalid="props.invalid ? 'true' : undefined"
    >
      <span
        v-for="tag in tags"
        :key="tag"
        class="inline-flex min-h-6 items-center gap-0.5 rounded-full border border-border bg-surface-3 pl-2 pr-0.5 text-[13px] font-medium"
      >
        <span
          aria-hidden="true"
          class="font-normal text-fg-3"
        >#</span>{{ tag }}
        <button
          type="button"
          class="flex size-6 items-center justify-center rounded-full text-fg-3 transition-colors hover:text-fg max-md:-my-[9px] max-md:-mr-2 max-md:size-11"
          :aria-label="removeTagAria(tag, locale)"
          @click="tags = tags.filter((t) => t !== tag)"
        >
          <PhX
            :size="14"
          />
        </button>
      </span>
      <input
        :id="props.inputId"
        v-model="draft"
        type="text"
        autocomplete="off"
        spellcheck="false"
        :maxlength="LIMITS.tag"
        :placeholder="resolveText(TEXTS.placeholder, locale)"
        :aria-label="resolveText(TEXTS.newTagAria, locale)"
        class="h-7 min-w-0 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-fg-3"
        :aria-describedby="props.errorId"
        @keydown="onKeydown"
      >
    </div>

    <!-- Подсказки: тихие чипы из фасетов, без уже выбранных тегов. -->
    <div
      v-if="availableSuggestions.length > 0"
      class="flex flex-wrap items-center gap-1"
      role="group"
      :aria-label="resolveText(TEXTS.suggestionsAria, locale)"
    >
      <button
        v-for="tag in availableSuggestions"
        :key="tag"
        type="button"
        class="inline-flex min-h-7 items-center rounded-full border border-border bg-transparent px-2 text-[13px] text-fg-3 transition-colors hover:border-border-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-ring max-md:min-h-11"
        @click="addSuggestion(tag)"
      >
        <span
          aria-hidden="true"
          class="mr-0.5 font-normal text-fg-3"
        >#</span>{{ tag }}
      </button>
    </div>
  </div>
</template>
