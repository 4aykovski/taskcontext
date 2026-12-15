<script setup lang="ts">
import type { Link, Task, TaskLinkCreateRequest } from '@/model'
import { PhArrowSquareOut, PhTrash } from '@phosphor-icons/vue'
import { computed, nextTick, ref } from 'vue'
import { resolveText } from '@/model'
import { withCreatedLink, withoutLink } from '@/modules/tasks/composables/link-changes'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { neighborAfterRemoval } from '@/modules/tasks/composables/neighbor'
import { useTaskGateway } from '@/modules/tasks/composables/page-host'
import { errorText, fieldErrorTexts, OPERATION_FAILED_MESSAGE } from '@/modules/tasks/composables/task-errors'
import { linkDomain } from '@/shared/lib/url'
import { Button } from '@/shared/ui/button'
import { showToast } from '@/shared/ui/toast'
import { removeAria, TEXTS } from './links-panel.texts'

const props = defineProps<{
  /** Документ задачи: список читается из него. */
  task: Task
}>()

const emit = defineEmits<{
  /** Документ после применённой ссылки: страница заменяет свой. */
  applied: [task: Task]
}>()

const locale = interfaceLocale()

/**
 * Вкладка «Ссылки» (дизайн §2.4.3): форма «Ссылка · Название · Добавить» и
 * список ссылок. Адрес проверяется до запроса — только `http://` или
 * `https://`; ошибка правила по полю показывается тем же текстом. Ссылка
 * открывается в новой вкладке с `rel="noopener"`; под названием — домен;
 * удаление доступно на наведении и фокусе (на тач — постоянно). Ответы
 * шлюза применяются к документу чистыми функциями, `GET /tasks/{id}` после
 * мутации не делается.
 */
const gateway = useTaskGateway()

/** Поле «Ссылка»: фокус после добавления и удаления последней ссылки. */
const urlElement = ref<HTMLInputElement | null>(null)

/** Ссылки записей: цель фокуса после удаления соседней. */
const linkElements = ref<Record<string, HTMLAnchorElement | null>>({})

const url = ref('')
const title = ref('')
const urlError = ref<string | null>(null)
const titleError = ref<string | null>(null)

const pending = ref(false)

const links = computed(() => props.task.links)

const canAdd = computed(() => url.value.trim() !== '' && !pending.value)

/** Адрес формы обязан начинаться с http:// или https://. */
function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value)
}

/** Фокус в поле «Ссылка». */
function focusUrl(): void {
  urlElement.value?.focus()
}

/** Добавляет ссылку: ответ дописывается в конец, форма очищается. */
async function submit(): Promise<void> {
  if (!canAdd.value)
    return

  const rawUrl = url.value.trim()

  urlError.value = null
  titleError.value = null

  if (!isHttpUrl(rawUrl)) {
    urlError.value = resolveText(TEXTS.urlError, locale)
    focusUrl()

    return
  }

  const body: TaskLinkCreateRequest = { url: rawUrl }

  const writtenTitle = title.value.trim()
  if (writtenTitle !== '')
    body.title = writtenTitle

  pending.value = true

  try {
    const link = await gateway.createLink(props.task.id, body)

    emit('applied', withCreatedLink(props.task, link))

    url.value = ''
    title.value = ''

    await nextTick()
    focusUrl()
  }
  catch (cause) {
    const fields = fieldErrorTexts(cause, interfaceLocale())

    if (fields?.url)
      urlError.value = fields.url
    else if (fields?.title)
      titleError.value = fields.title
    else
      showToast(errorText(cause, OPERATION_FAILED_MESSAGE, interfaceLocale()))
  }
  finally {
    pending.value = false
  }
}

/** Удаляет ссылку и уводит фокус на соседнюю или в поле «Ссылка». */
async function remove(link: Link): Promise<void> {
  if (pending.value)
    return

  const next = neighborAfterRemoval(props.task.links, link.id)

  pending.value = true

  try {
    await gateway.deleteLink(props.task.id, link.id)

    emit('applied', withoutLink(props.task, link.id))

    await nextTick()

    if (next)
      linkElements.value[next.id]?.focus()
    else
      focusUrl()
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
    <!-- Форма: адрес обязателен, название необязательно; пустое название
         без названия показывается домен. Ошибки полей — под соответствующим полем. -->
    <form
      class="border-b border-border px-4 py-3"
      novalidate
      @submit.prevent="submit"
    >
      <label
        for="link-url"
        class="mb-1.5 block text-[13px] font-medium text-fg-2"
      >
        {{ resolveText(TEXTS.urlLabel, locale) }}
      </label>

      <input
        id="link-url"
        ref="urlElement"
        v-model="url"
        type="url"
        inputmode="url"
        autocomplete="url"
        placeholder="https://…"
        spellcheck="false"
        class="w-full rounded-md border bg-surface-2 px-3 py-2 text-sm text-fg placeholder:text-fg-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        :class="urlError ? 'border-destructive' : 'border-border-ctrl'"
        :aria-invalid="urlError ? true : undefined"
        aria-describedby="link-url-error"
      >

      <p
        v-if="urlError"
        id="link-url-error"
        class="mt-1 text-xs text-destructive"
        role="alert"
      >
        {{ urlError }}
      </p>

      <label
        for="link-title"
        class="mt-3 mb-1.5 block text-[13px] font-medium text-fg-2"
      >
        {{ resolveText(TEXTS.titleLabel, locale) }}
      </label>

      <input
        id="link-title"
        v-model="title"
        type="text"
        maxlength="200"
        :placeholder="resolveText(TEXTS.titlePlaceholder, locale)"
        spellcheck="false"
        class="w-full rounded-md border bg-surface-2 px-3 py-2 text-sm text-fg placeholder:text-fg-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        :class="titleError ? 'border-destructive' : 'border-border-ctrl'"
        :aria-invalid="titleError ? true : undefined"
        aria-describedby="link-title-error"
      >

      <p
        v-if="titleError"
        id="link-title-error"
        class="mt-1 text-xs text-destructive"
        role="alert"
      >
        {{ titleError }}
      </p>

      <div
        class="mt-3 flex justify-end"
      >
        <Button
          type="submit"
          size="sm"
          :disabled="!canAdd"
        >
          {{ resolveText(TEXTS.add, locale) }}
        </Button>
      </div>
    </form>

    <!-- Список: название открывается в новой вкладке, под ним домен;
         удаление — на наведении и фокусе (на тач — постоянно). -->
    <div
      class="min-h-0 flex-1 overflow-y-auto px-4 py-2"
    >
      <p
        v-if="links.length === 0"
        class="py-2 text-sm leading-[1.6] text-fg-3"
      >
        {{ resolveText(TEXTS.empty, locale) }}
      </p>

      <ul
        v-else
        class="flex flex-col gap-1"
      >
        <li
          v-for="link in links"
          :key="link.id"
          class="group flex items-start gap-2 rounded-md px-3 py-2"
        >
          <a
            :ref="(element) => { linkElements[link.id] = element as HTMLAnchorElement | null }"
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
            class="min-w-0 flex-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span
              class="flex items-center gap-1.5 text-[15px] leading-[1.5] text-fg"
            >
              <PhArrowSquareOut
                :size="14"
                class="shrink-0 text-fg-3"
                aria-hidden="true"
              />
              <span
                class="truncate"
              >{{ link.title }}</span>
            </span>
            <span
              class="mt-0.5 block truncate text-xs leading-none text-fg-3"
            >{{ linkDomain(link.url) }}</span>
          </a>

          <button
            type="button"
            class="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-3 opacity-0 transition-opacity duration-150 hover:bg-surface-2 hover:text-destructive focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 max-md:size-11 max-md:opacity-100"
            :aria-label="removeAria(link.title, locale)"
            @click="remove(link)"
          >
            <PhTrash
              :size="16"
            />
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
