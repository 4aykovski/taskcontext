<script setup lang="ts">
import type { App } from 'obsidian'
import type { TaskStatus } from '@/model'
import { PhUserCircle } from '@phosphor-icons/vue'
import { Platform } from 'obsidian'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { ref } from 'vue'
import { Kbd } from '@/shared/ui/kbd'
import { profileHotkeyRows } from '../obsidian-hotkeys'
import { STATUS_TABS } from '../statuses'
import { usePortalTarget } from './portal-target'

/**
 * Профиль в панели инструментов сводки (§2.3 без имени пользователя — в
 * плагине нет пользователя): счётчики трёх статусов из `getTaskCounts`
 * с переходом на вкладку сводки и блок «Горячие клавиши» — команды
 * TaskContext с назначениями Obsidian, без назначения — «не назначено».
 * Портал — в контейнер вида (решение 3).
 */
const props = defineProps<{
  counts: { active: number, completed: number, archived: number } | null
  /** Приложение Obsidian: назначенные хоткеи читаются на каждое открытие. */
  app: App
}>()

const emit = defineEmits<{
  /** Счётчик статуса: сводка переключает вкладку. */
  selectStatus: [status: TaskStatus]
  /** Поповер открылся: счётчики перечитываются. */
  opened: []
}>()

const portalTarget = usePortalTarget()

/** Строки «Горячие клавиши»: пустые до первого открытия поповера. */
const hotkeyRows = ref<Array<{ name: string, keys: string[] }>>([])

/** Открытие: назначения хоткеев могли измениться в настройках Obsidian. */
function onOpenChange(open: boolean): void {
  if (open) {
    hotkeyRows.value = profileHotkeyRows(props.app, Platform.isMacOS)
    emit('opened')
  }
}
</script>

<template>
  <PopoverRoot
    @update:open="onOpenChange"
  >
    <PopoverTrigger
      as-child
    >
      <button
        type="button"
        aria-label="Профиль"
        class="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors duration-150 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
      >
        <PhUserCircle
          aria-hidden="true"
          class="size-5"
        />
      </button>
    </PopoverTrigger>
    <PopoverPortal
      :to="portalTarget"
    >
      <PopoverContent
        align="end"
        :side-offset="6"
        class="z-50 w-[320px] rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
      >
        <!-- Счётчики трёх статусов: точки и подписи — единая таблица
             статусов (§2.2), клик переводит сводку на вкладку. -->
        <div
          class="grid grid-cols-3 gap-2"
        >
          <button
            v-for="tab in STATUS_TABS"
            :key="tab.value"
            type="button"
            class="flex min-h-[62px] flex-col items-start justify-center gap-1 rounded-[10px] border border-border bg-card px-3 py-2 text-left transition-[background-color,border-color,color] duration-[120ms] hover:border-border-strong hover:bg-surface-2 active:scale-[.99]"
            :data-testid="`profile-count-${tab.value}`"
            @click="emit('selectStatus', tab.value)"
          >
            <span
              class="text-lg font-semibold leading-none text-fg tabular-nums"
            >{{ counts?.[tab.value] ?? 0 }}</span>
            <span
              class="flex items-center gap-1.5 text-[13px] leading-none text-fg-3"
            >
              <span
                aria-hidden="true"
                class="size-2 shrink-0 rounded-full"
                :class="tab.dot"
              />
              {{ tab.label }}
            </span>
          </button>
        </div>

        <!-- Горячие клавиши (§2.3): команды TaskContext с назначениями
             Obsidian; без назначения — «не назначено». -->
        <div
          class="mt-3 flex flex-col gap-1.5 border-t border-border pt-3"
        >
          <span
            class="text-xs tracking-[0.06em] uppercase text-fg-3"
          >
            Горячие клавиши
          </span>
          <div
            class="flex flex-col gap-1 text-[13px] text-fg-3"
          >
            <span
              v-for="row in hotkeyRows"
              :key="row.name"
              class="flex items-center gap-1.5"
            >
              <template
                v-if="row.keys.length > 0"
              >
                <Kbd
                  v-for="label in row.keys"
                  :key="label"
                  class="border border-border bg-surface-2 text-fg-3"
                >{{ label }}</Kbd>
              </template>
              <span
                v-else
                class="text-fg-3"
              >Не назначено</span>
              {{ row.name }}
            </span>
          </div>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
