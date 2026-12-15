<script setup lang="ts">
import { PhCaretDown } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { LIMITS, resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { filterSuggestions } from '@/modules/tasks/composables/suggestion-filter'
import Input from '@/shared/ui/input/Input.vue'
import { TEXTS } from './category-input.texts'
import FormField from './FormField.vue'

const props = defineProps<{
  /** Id поля: цель подписи `<label for>` и `aria-controls` списка. */
  id: string
  /** Текст ошибки правила поля под полем. */
  error?: string
  /** Существующие категории — имена из фасетов. */
  suggestions?: string[]
}>()

/**
 * Поле «Категория»: свободный текст с подсказками из существующих значений
 * задач владельца любого статуса (фасеты). Вместо нативного `datalist` —
 * собственный список в токенах интерфейса: при фокусе показывает все
 * категории, при вводе фильтрует; стрелки ←/↑/↓/→, `Enter` выбирает,
 * `Esc` закрывает, свободный текст сохраняется как есть. Один контрол для
 * формы деталей и «Новой задачи» (дизайн §2.5: поля те же).
 */
const locale = interfaceLocale()

/** Категория как введена; очистка — пустая строка. */
const category = defineModel<string>({ required: true })

const root = ref<HTMLElement | null>(null)
const open = ref(false)
const activeIndex = ref(-1)

const suggestionsId = computed(() => `${props.id}-suggestions`)
const filtered = computed(() => filterSuggestions(category.value, props.suggestions ?? []))
const listOpen = computed(() => open.value && filtered.value.length > 0)
const activeOptionId = computed(() => (listOpen.value && activeIndex.value >= 0
  ? optionId(activeIndex.value)
  : undefined))

function optionId(index: number): string {
  return `${props.id}-option-${index}`
}

/** Открыть список: при фокусе и по стрелке вниз, без выбранного пункта. */
function openList(): void {
  open.value = true
  activeIndex.value = -1
}

/** Закрыть список и снять активный пункт. */
function closeList(): void {
  open.value = false
  activeIndex.value = -1
}

/** Выбрать категорию из списка: текст поля становится её именем. */
function choose(name: string): void {
  category.value = name
  closeList()
}

/** Прокрутить активный пункт в видимую часть списка. */
function revealActive(): void {
  const option = document.getElementById(optionId(activeIndex.value))
  option?.scrollIntoView({ block: 'nearest' })
}

/**
 * Клавиатура combobox: стрелки ходят по списку, `Enter` выбирает активный
 * пункт и не отправляет форму, `Esc` закрывает список (и не отменяет
 * форму — событие не всплывает), `Tab` просто закрывает.
 */
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    event.stopPropagation()
    closeList()

    return
  }

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!open.value)
      openList()

    const count = filtered.value.length
    if (count === 0)
      return

    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    activeIndex.value = (activeIndex.value + step + count) % count
    revealActive()

    return
  }

  // Пока список открыт, `Enter` не отправляет форму: с активным пунктом он
  // выбирает его, без активного — просто закрывает подсказки.
  if (event.key === 'Enter' && listOpen.value) {
    event.preventDefault()
    event.stopPropagation()

    if (activeIndex.value >= 0)
      choose(filtered.value[activeIndex.value]!)
    else
      closeList()

    return
  }

  if (event.key === 'Tab')
    closeList()
}

/** Уход фокуса из поля и списка закрывает подсказки. */
function onFocusout(event: FocusEvent): void {
  const next = event.relatedTarget
  if (next instanceof Node && root.value?.contains(next))
    return

  closeList()
}
</script>

<template>
  <FormField
    :id="props.id"
    :label="resolveText(TEXTS.label, locale)"
    :error="props.error"
  >
    <template
      #default="{ invalid, describedBy }"
    >
      <div
        ref="root"
        class="relative"
      >
        <Input
          :id="props.id"
          v-model="category"
          type="text"
          role="combobox"
          autocomplete="off"
          spellcheck="false"
          aria-autocomplete="list"
          :aria-expanded="listOpen ? 'true' : 'false'"
          :aria-controls="suggestionsId"
          :aria-activedescendant="activeOptionId"
          :maxlength="LIMITS.category"
          class="bg-surface-2 pr-9 dark:bg-surface-2"
          :aria-invalid="invalid || undefined"
          :aria-describedby="describedBy"
          @focus="openList"
          @input="activeIndex = -1"
          @keydown="onKeydown"
          @focusout="onFocusout"
        />
        <PhCaretDown
          aria-hidden="true"
          class="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-fg-3"
        />

        <!-- Подсказки: те же токены, что у панелей контекста. -->
        <ul
          v-if="listOpen"
          :id="suggestionsId"
          role="listbox"
          :aria-label="resolveText(TEXTS.listAria, locale)"
          class="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border-strong bg-card p-1 shadow-[var(--shadow-lg)]"
        >
          <li
            v-for="(name, index) in filtered"
            :id="optionId(index)"
            :key="name"
            role="option"
            :aria-selected="index === activeIndex"
            class="flex min-h-8 cursor-pointer items-center rounded-md px-2.5 text-[13px] text-fg-2 transition-colors duration-100 max-md:min-h-11"
            :class="index === activeIndex
              ? 'bg-surface-3 text-fg'
              : 'hover:bg-surface-3 hover:text-fg'"
            @mousedown.prevent
            @mouseenter="activeIndex = index"
            @click="choose(name)"
          >
            {{ name }}
          </li>
        </ul>
      </div>
    </template>
  </FormField>
</template>
