<script setup lang="ts">
import type { TaskFacets } from '@/shared/data'
import { PhFolder, PhHash, PhX } from '@phosphor-icons/vue'
import { useMediaQuery } from '@vueuse/core'
import { computed, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { useSummaryView } from '../composables/use-summary-view'
import { moreTags, TEXTS } from './summary-filters.texts'

const props = defineProps<{
  /** Фасеты текущего статуса; без них фильтры не показываются. */
  facets: TaskFacets | null
}>()

/** Состояние вида: писатели фильтров рядом с чипами. */
const view = useSummaryView()

/** Ниже 768px ленты тегов прокручиваются целиком — свёртывания нет. */
const isMobile = useMediaQuery('(max-width: 767px)')

/** Язык Obsidian: смена языка применяется перезапуском (ADR 0008). */
const locale = interfaceLocale()

/** Свёрнут ли список тегов на десктопе. */
const tagsExpanded = ref(false)

/** Категории и теги фасета; пусто, пока фасеты не пришли. */
const categories = computed(() => props.facets?.categories ?? [])
const tags = computed(() => props.facets?.tags ?? [])

/**
 * Теги в порядке показа: выбранные всегда впереди (§2.2 п. 4), внутри
 * групп — порядок фасета (алфавит).
 */
const orderedTags = computed(() => {
  const selected = view.state.value.tags
  return [...tags.value.filter(tag => selected.includes(tag.name)), ...tags.value.filter(tag => !selected.includes(tag.name))]
})

/** Видимые теги: все на мобильной и при раскрытии, иначе 7 с учётом выбранных. */
const visibleTags = computed(() => {
  const limit = Math.max(7, view.state.value.tags.length)
  return tagsExpanded.value || isMobile.value
    ? orderedTags.value
    : orderedTags.value.slice(0, limit)
})

/** Сколько тегов спрятано за кнопкой «+ ещё N». */
const hiddenTagsCount = computed(() => orderedTags.value.length - visibleTags.value.length)

/** Тихий чип категории: общая строка у «Все» и у каждой категории (§2.2 п. 4). */
const categoryChipClass = 'relative flex h-[30px] shrink-0 items-center gap-1.5 rounded-lg border border-transparent px-2 text-[13px] text-fg-2 transition-colors duration-150 hover:border-border hover:bg-card focus-visible:outline-2 focus-visible:outline-ring max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[7px] max-md:after:content-[\'\']'

/** Активная категория — единственная поднятая карточка-чип (§2.2 п. 4). */
const categoryChipActiveClass = 'border-border-strong bg-surface-3 text-fg hover:border-border-strong hover:bg-surface-3'

/** Строка группы фильтров: подпись слева, лента чипов справа. */
const filterRowClass = 'flex min-w-0 items-center gap-4 max-[768px]:gap-3 max-[768px]:pl-4'

/** Подпись группы: колонка 112px на десктопе, 114px с полем на мобильной. */
const filterLabelClass = 'flex w-[112px] shrink-0 items-center gap-1.5 text-[13px] text-fg-3 max-[768px]:w-[114px]'

/** Лента чипов группы: перенос на десктопе, прокрутка на мобильной. */
const filterChipsClass = 'flex min-w-0 flex-1 flex-wrap items-center gap-1 max-[768px]:flex-nowrap max-[768px]:overflow-x-auto'
</script>

<template>
  <!-- Фильтры §2.2 п. 4: воздух 18px сверху; колонка подписей 112px с
       зазором 16px на десктопе, на мобильной поле 16px слева, подпись
       114px, зазор 12px; каждая группа — строка с горизонтальной
       прокруткой чипов. -->
  <section
    v-if="categories.length > 0 || tags.length > 0"
    :aria-label="resolveText(TEXTS.filtersAria, locale)"
    class="mt-[18px] flex flex-col gap-1.5"
  >
    <!-- Категории: тихие элементы без коробок, активная — поднятый чип;
         одиночный выбор, повторный клик сбрасывает на «Все». -->
    <div
      v-if="categories.length > 0"
      :class="filterRowClass"
    >
      <span
        :class="filterLabelClass"
      >
        <PhFolder
          aria-hidden="true"
          class="size-3.5 shrink-0"
        />
        {{ resolveText(TEXTS.category, locale) }}
      </span>
      <div
        :class="filterChipsClass"
      >
        <button
          type="button"
          :aria-pressed="view.state.value.category === null"
          :class="[categoryChipClass, view.state.value.category === null ? categoryChipActiveClass : '']"
          data-testid="category-all"
          @click="view.setCategory(null)"
        >
          {{ resolveText(TEXTS.all, locale) }}
        </button>
        <button
          v-for="category in categories"
          :key="category.name"
          type="button"
          :aria-pressed="view.state.value.category === category.name"
          :class="[categoryChipClass, view.state.value.category === category.name ? categoryChipActiveClass : '']"
          :data-testid="`category-${category.name}`"
          @click="view.setCategory(category.name)"
        >
          <span>{{ category.name }}</span>
          <span
            class="text-xs tabular-nums text-fg-3"
          >{{ category.count }}</span>
        </button>
      </div>
    </div>

    <!-- Теги: таблетки с приглушённым префиксом, множественный выбор по
         «ИЛИ»; выбранный инвертируется в белый и получает ×. На десктопе
         первые 7 (выбранные впереди), остальные за «+ ещё N»; ниже 768px
         лента прокручивается целиком. -->
    <div
      v-if="tags.length > 0"
      :class="filterRowClass"
    >
      <span
        :class="filterLabelClass"
      >
        <PhHash
          aria-hidden="true"
          class="size-3.5 shrink-0"
        />
        {{ resolveText(TEXTS.tags, locale) }}
      </span>
      <div
        :class="filterChipsClass"
      >
        <button
          v-for="tag in visibleTags"
          :key="tag.name"
          type="button"
          :aria-pressed="view.state.value.tags.includes(tag.name)"
          class="relative flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2 max-md:after:content-['']"
          :class="view.state.value.tags.includes(tag.name)
            ? 'border-transparent bg-primary text-primary-foreground hover:bg-primary'
            : 'border-border bg-card text-fg-2 hover:text-fg'"
          :data-testid="`tag-${tag.name}`"
          @click="view.toggleTag(tag.name)"
        >
          <span
            aria-hidden="true"
            :class="view.state.value.tags.includes(tag.name) ? 'opacity-60' : 'text-fg-3'"
          >#</span>
          <span>{{ tag.name }}</span>
          <PhX
            v-if="view.state.value.tags.includes(tag.name)"
            aria-hidden="true"
            class="size-3"
          />
        </button>
        <button
          v-if="tagsExpanded || hiddenTagsCount > 0"
          type="button"
          class="hidden h-7 shrink-0 items-center px-2 text-[13px] text-fg-3 transition-colors duration-150 hover:text-fg-2 focus-visible:outline-2 focus-visible:outline-ring min-[768px]:inline-flex"
          data-testid="tags-toggle"
          @click="tagsExpanded = !tagsExpanded"
        >
          {{ tagsExpanded ? resolveText(TEXTS.collapse, locale) : moreTags(hiddenTagsCount, locale) }}
        </button>
      </div>
    </div>
  </section>
</template>
